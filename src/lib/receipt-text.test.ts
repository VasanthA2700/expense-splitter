import { parseReceiptText } from './receipt-text'

describe('parseReceiptText', () => {
  it('reads a restaurant bill whose numbers add up', () => {
    const r = parseReceiptText(`TOIT BREWPUB
Indiranagar · Table 12
Date: 08/12/2026  Time 21:14
Margherita pizza     480.00
Pepperoni pizza      560.00
Beer x2              600.00
Garlic bread         220.00
Sub Total           1860.00
CGST 2.5%             46.50
SGST 2.5%             46.50
Service charge        93.00
Grand Total         2046.00
Paid by UPI         2046.00
Thank you!`)
    expect(r).toEqual({
      merchant: 'TOIT BREWPUB',
      date: '2026-12-08',
      items: [
        { name: 'Margherita pizza', price: 480 },
        { name: 'Pepperoni pizza', price: 560 },
        { name: 'Beer x2', price: 600 },
        { name: 'Garlic bread', price: 220 },
      ],
      extras: [
        { name: 'CGST 2.5%', price: 46.5 },
        { name: 'SGST 2.5%', price: 46.5 },
        { name: 'Service charge', price: 93 },
      ],
      total: 2046,
      confident: true,
    })
  })

  it('reads ₹, Rs and Indian digit grouping, and subtracts discounts', () => {
    const r = parseReceiptText(`More Supermarket
Atta 5kg           ₹ 1,250
Toor dal           Rs 180
Discount            50
TOTAL              ₹1,380`)
    expect(r.items.map((i) => i.price)).toEqual([1250, 180])
    expect(r.extras).toEqual([{ name: 'Discount', price: -50 }])
    expect(r.total).toBe(1380)
    expect(r.confident).toBe(true)
  })

  it('fixes a digit OCR commonly misreads when that makes the total', () => {
    // OCR read 480 as 430: only 3 → 8 makes the items add up.
    const r = parseReceiptText(`Cafe
Pizza 430
Coke 60
Total 540`)
    expect(r.items).toEqual([
      { name: 'Pizza', price: 480 },
      { name: 'Coke', price: 60 },
    ])
    expect(r.confident).toBe(true)
  })

  it('is not confident when a misread line cannot be put right', () => {
    const r = parseReceiptText(`Cafe
Pizza 437
Coke 60
Total 540`)
    expect(r.items).toHaveLength(2)
    expect(r.confident).toBe(false)
  })

  it('reads quantity and rate columns, and uses them to fix the amount', () => {
    // A real phone photo, read on the device: zeros became sixes.
    const r = parseReceiptText(`SARAVANA BHAVAN
GSTIN 33AABCS1234F125
Bill No: 4521 Date: 08/12/2026
Item               Qty    Rate Amount
Masala Dosa          2 120.60 240.00
Ghee Roast           1 160.00 160.00
Filter Coffee        3   45.06 135.00
Mini Tiffin          1 210.00 216.00
Sub Total                        745.00
COST 2.5%                        18.63
SGST 2.5%                         18.63
Grand Total                    t 782.26
Paid via UP]                    782.26`)
    expect(r.items).toEqual([
      { name: 'Masala Dosa', price: 240 },
      { name: 'Ghee Roast', price: 160 },
      { name: 'Filter Coffee', price: 135 },
      { name: 'Mini Tiffin', price: 210 },
    ])
    expect(r.extras.map((e) => e.price)).toEqual([18.63, 18.63])
    expect(r.total).toBe(782.26)
    expect(r.confident).toBe(true)
  })

  it('drops a stray third decimal', () => {
    const r = parseReceiptText(`Bar
Beer pint x2      600.060
Total 600`)
    // Not 600060: the stray digit is dropped, and the misread paise (600.06)
    // are put right because the total says 600.
    expect(r.items).toEqual([{ name: 'Beer pint x2', price: 600 }])
    expect(r.confident).toBe(true)
  })

  it('does not trust items that are off by more than rounding', () => {
    // 751.60 against a subtotal of 745 used to pass as "within 1%".
    const r = parseReceiptText(`Cafe
Dosa 240.00
Roast 166.60
Coffee 135.00
Tiffin 210.00
Sub Total 745.00
Total 745.00`)
    expect(r.confident).toBe(false)
  })

  it('is not confident without a total or without items', () => {
    expect(parseReceiptText('Pizza 480\nCoke 60').confident).toBe(false)
    expect(parseReceiptText('Total 540').confident).toBe(false)
    expect(parseReceiptText('').items).toEqual([])
  })

  it('skips payment and reference lines', () => {
    const r = parseReceiptText(`Shop
Bill No 10234
Phone 9876543210
Tea 20
Cash 100
Change 80
Total 20`)
    expect(r.items).toEqual([{ name: 'Tea', price: 20 }])
    expect(r.confident).toBe(true)
  })
})

// Text exactly as the on-device reader (tesseract.js) produced it from photos
// of Indian bills, in a test round of eight bills at three photo qualities.
describe('real on-device readings', () => {
  it('skips the date and the item count on a supermarket bill', () => {
    const r = parseReceiptText(`DMART
Avenue Supermarts Ltd
Bill Dt: 23/12/26
Aashirvaad Atta Skg        265.00
Amul Butter 500g           275.00
Maggi Noodles 12pk         168.00
Surf Excel 2kg             390.00
Colgate 200g x2            196.00
Tata Salt lkg               28.00
Bananas 1 dozen             60.00
Onion 2kg                   90.00
Tomato 1kg                  40.00
Paneer 200g                 95.00
Curd 1kg                    80.00
Biscuits Combo             149.50
Dettol Handwash            320.00
Items: 13
Total Amount             2156.50
card                     2156.50`)
    expect(r.items).toHaveLength(13)
    expect(r.total).toBe(2156.5)
    expect(r.date).toBe('2026-12-23')
    expect(r.confident).toBe(true)
  })

  it('reads a fuel slip, which has an amount but no total line', () => {
    const r = parseReceiptText(`INDIAN OIL
COCO Anna Salai
Date: 24/12/2026 Time: 09:15
Product: PETROL
Rate: Rs 101.84/L
Volume: 19.64 L
Amount: Rs 2000.00
Mode: CARD`)
    expect(r.total).toBe(2000)
    expect(r.items).toEqual([])
    expect(r.confident).toBe(true)
  })

  it('reads "27 Dec 2026" as a date, not a price, and taxes as an extra', () => {
    const r = parseReceiptText(`Paradise Biryani
Order #87213 27 Dec 2026
Chicken Biryani x2         580.00
Double Ka Meetha            90.00
Item Total                 670.00
Delivery fee                30.00
Packing charges             20.00
Taxes                       34.00
Discount                  -142.00
To Pay                     612.00`)
    expect(r.date).toBe('2026-12-27')
    expect(r.items.map((i) => i.price)).toEqual([580, 90])
    expect(r.total).toBe(612)
    expect(r.confident).toBe(true)
  })

  it('puts right every ".00" a blurry photo read as ".09"', () => {
    const r = parseReceiptText(`Third Mave Coffee
Koramanga yy  Bengalyry
18/12/2026 17.4,
Cappucc ing            220.00
Cold Brey             260.09
Croissant             180.09
Subtotal             660.09
GST 2.54             16.59
SGST 2.54,             16.59
Total                 693.09`)
    expect(r.total).toBe(693)
    expect(r.items.map((i) => i.price)).toEqual([220, 260, 180])
    expect(r.confident).toBe(true)
  })

  it('puts right one item price misread by a few paise', () => {
    const r = parseReceiptText(`IYENGAR CAKES & BAKES
25.12.2026
Black Forest 1kg    1 x 850 850.00
Veg Puff          6x25 150.09
Plum Cake          1x 240 240.00
TOTAL Rs. 1,240.00`)
    expect(r.total).toBe(1240)
    expect(r.items.map((i) => i.price)).toEqual([850, 150, 240])
  })

  it('checks a misread subtotal against the total less tax', () => {
    const r = parseReceiptText(`SARAVANA BHAVAN
Bill No: 4521 Date: 20/12/2026
Item              Qty Rate Amount
Masala Dosa        2 120.00 240.00
Ghee Roast         1 180.00 189.00
IdUi Vada          3 90.00 270.00
Filter Coffee      4 60.00 240.00
Paneer Butter Masala 1 320.00 320.00
Sub Total                   1256.00
CGST @2.5%                    31.25
SGST @2.5%                    31.25
Service Charge 5%             62.50
Round Off                      0.00
Grand Total            3 1375.00`)
    expect(r.items.find((i) => i.name === 'Ghee Roast')?.price).toBe(180)
    expect(r.total).toBe(1375)
    expect(r.confident).toBe(true)
  })
})
