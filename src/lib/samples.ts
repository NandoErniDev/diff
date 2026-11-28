export const SAMPLE_ORIGINAL = `type Invoice = {
  id: string
  total: number
}

export function sumInvoices(invoices: Invoice[]) {
  let total = 0
  for (const invoice of invoices) {
    total += invoice.total
  }
  return total
}

export const CURRENCY = "CHF"
`

export const SAMPLE_MODIFIED = `type Invoice = {
  id: string
  total: number
  paid?: boolean
}

export function sumInvoices(invoices: Invoice[]): number {
  let total = 0
  for (const invoice of invoices) {
    if (invoice.paid === false) continue
    total += invoice.total
  }
  return Math.round(total * 100) / 100
}

export const CURRENCY = "CHF"
export const ROUNDING = 2
`

export const SAMPLE_JSON_ORIGINAL = `{
  "id": "inv_1042",
  "currency": "CHF",
  "total": 1200,
  "paid": false,
  "customer": {
    "name": "Nando Erni",
    "email": "nando@example.ch"
  },
  "items": [
    { "sku": "A-1", "qty": 2, "price": 400 },
    { "sku": "B-7", "qty": 1, "price": 400 }
  ]
}
`

export const SAMPLE_JSON_MODIFIED = `{
  "id": "inv_1042",
  "total": 1350,
  "paid": true,
  "customer": {
    "name": "Nando Erni",
    "email": "nando@naerdev.ch"
  },
  "items": [
    { "sku": "A-1", "qty": 3, "price": 400 },
    { "sku": "B-7", "qty": 1, "price": 150 }
  ],
  "note": "Paid via bank transfer"
}
`
