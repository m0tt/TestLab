import { Router } from 'express';
import type { Database } from 'better-sqlite3';
import PDFDocument from 'pdfkit';
import { toPrice } from '../validation.js';

/**
 * `/api/download/report.{csv,pdf,txt}`: generated product reports, sent as attachments.
 * Public. They are built from the current product data with no timestamps (the PDF's creation
 * date is fixed), so after a reset each report is byte-for-byte the same every time.
 */

interface ReportRow {
  id: number;
  sku: string;
  name: string;
  category: string;
  price_cents: number;
  stock: number;
  rating: number;
}

interface CategoryRow {
  category: string;
  products: number;
  in_stock: number;
  units: number;
  value_cents: number;
}

/** Fixed so the PDF bytes don't change between requests. */
const PDF_DATE = new Date(Date.UTC(2026, 0, 1, 9, 0, 0));

const money = (cents: number) => toPrice(cents).toFixed(2);

/** Quotes a CSV field when it contains a comma, quote or line break (RFC 4180). */
function csvField(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function createDownloadRouter(db: Database) {
  const router = Router();

  const products = () =>
    db
      .prepare(
        'SELECT id, sku, name, category, price_cents, stock, rating FROM products ORDER BY id',
      )
      .all() as ReportRow[];

  const categories = () =>
    db
      .prepare(
        `SELECT category, COUNT(*) AS products, SUM(stock > 0) AS in_stock, SUM(stock) AS units,
                SUM(stock * price_cents) AS value_cents
         FROM products GROUP BY category ORDER BY category`,
      )
      .all() as CategoryRow[];

  router.get('/download/report.csv', (_req, res) => {
    const header = ['id', 'sku', 'name', 'category', 'price', 'stock', 'rating'];
    const lines = products().map((p) =>
      [p.id, p.sku, p.name, p.category, money(p.price_cents), p.stock, p.rating]
        .map(csvField)
        .join(','),
    );
    res.attachment('report.csv');
    res.type('text/csv; charset=utf-8');
    res.send([header.join(','), ...lines].join('\r\n') + '\r\n');
  });

  router.get('/download/report.txt', (_req, res) => {
    const rows = categories();
    const totalProducts = rows.reduce((sum, r) => sum + r.products, 0);
    const totalInStock = rows.reduce((sum, r) => sum + r.in_stock, 0);
    const totalUnits = rows.reduce((sum, r) => sum + r.units, 0);
    const totalValue = rows.reduce((sum, r) => sum + r.value_cents, 0);
    const line = (cells: (string | number)[]) =>
      cells.map((c, i) => (i === 0 ? String(c).padEnd(14) : String(c).padStart(12))).join('');
    const text = [
      'TestLab inventory report',
      '========================',
      '',
      line(['Category', 'Products', 'In stock', 'Units', 'Value']),
      '-'.repeat(62),
      ...rows.map((r) => line([r.category, r.products, r.in_stock, r.units, money(r.value_cents)])),
      '-'.repeat(62),
      line(['Total', totalProducts, totalInStock, totalUnits, money(totalValue)]),
      '',
    ].join('\n');
    res.attachment('report.txt');
    res.type('text/plain; charset=utf-8');
    res.send(text);
  });

  router.get('/download/report.pdf', (_req, res) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 50,
      info: { Title: 'TestLab product report', Author: 'TestLab', CreationDate: PDF_DATE },
    });
    res.attachment('report.pdf');
    res.type('application/pdf');
    doc.pipe(res);

    doc.fontSize(20).text('TestLab product report');
    doc.moveDown(0.5).fontSize(10).fillColor('#555').text('Practice data, not real products.');
    doc.fillColor('#000').moveDown();

    const columns = [
      { title: 'ID', x: 50, width: 30 },
      { title: 'SKU', x: 80, width: 70 },
      { title: 'Name', x: 150, width: 200 },
      { title: 'Category', x: 350, width: 80 },
      { title: 'Price', x: 430, width: 55, align: 'right' as const },
      { title: 'Stock', x: 490, width: 50, align: 'right' as const },
    ];
    const row = (cells: (string | number)[], bold = false) => {
      if (doc.y > doc.page.height - 70) doc.addPage();
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9);
      columns.forEach((col, i) =>
        doc.text(String(cells[i]), col.x, y, {
          width: col.width,
          align: col.align ?? 'left',
          lineBreak: false,
          ellipsis: true,
        }),
      );
      doc.x = 50;
      doc.y = y + 15;
    };

    row(
      columns.map((c) => c.title),
      true,
    );
    for (const p of products()) {
      row([p.id, p.sku, p.name, p.category, money(p.price_cents), p.stock]);
    }
    doc.end();
  });

  return router;
}
