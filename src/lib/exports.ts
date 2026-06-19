import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function exportToExcel(filename: string, sheets: Array<{ name: string; rows: Record<string, unknown>[] }>) {
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.json_to_sheet(s.rows);
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportToPDF(opts: {
  filename: string;
  title: string;
  subtitle?: string;
  tables: Array<{ heading: string; columns: string[]; rows: (string | number)[][] }>;
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(18); doc.text(opts.title, 40, 50);
  if (opts.subtitle) { doc.setFontSize(11); doc.setTextColor(120); doc.text(opts.subtitle, 40, 70); }
  let startY = 90;
  for (const t of opts.tables) {
    doc.setFontSize(13); doc.setTextColor(20); doc.text(t.heading, 40, startY);
    autoTable(doc, {
      startY: startY + 8,
      head: [t.columns],
      body: t.rows,
      styles: { fontSize: 9 },
      headStyles: { fillColor: [30, 64, 175] },
      margin: { left: 40, right: 40 },
    });
    // @ts-expect-error lastAutoTable injected by plugin
    startY = doc.lastAutoTable.finalY + 30;
    if (startY > 750) { doc.addPage(); startY = 50; }
  }
  doc.save(`${opts.filename}.pdf`);
}
