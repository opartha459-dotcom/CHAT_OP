// Clean CSV and Multi-Sheet Excel (.xls SpreadsheetML) Export Builder

function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers, rows) {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

function escapeXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildExcelWorkbook(sheets = []) {
  const sheetXml = sheets
    .map(({ name, headers = [], rows = [], currencyCols = [] }) => {
      const safeName = escapeXml(String(name || 'Sheet').slice(0, 31));
      const headerRow = `<Row>${headers
        .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
        .join('')}</Row>`;

      const dataRows = rows
        .map((r) => {
          const cells = r
            .map((cell, idx) => {
              const isNum = typeof cell === 'number' && !Number.isNaN(cell);
              const isCurrency = isNum && currencyCols.includes(idx);
              const styleAttr = isCurrency ? ' ss:StyleID="Currency"' : '';
              const type = isNum ? 'Number' : 'String';
              return `<Cell${styleAttr}><Data ss:Type="${type}">${escapeXml(cell)}</Data></Cell>`;
            })
            .join('');
          return `<Row>${cells}</Row>`;
        })
        .join('');

      return `<Worksheet ss:Name="${safeName}"><Table>${headerRow}${dataRows}</Table></Worksheet>`;
    })
    .join('');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#4F46E5" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Currency">
   <NumberFormat ss:Format="&#8377;#,##0.00"/>
  </Style>
 </Styles>
 ${sheetXml}
</Workbook>`;
}

module.exports = {
  buildCsv,
  buildExcelWorkbook
};
