import { describe, expect, it } from 'vitest';
import { buildCsvString, escapeCsvCell } from '@/lib/csv';

describe('RFC-4180 CSV serializer & formula-injection protection', () => {
  it('escapes commas, double quotes, and newlines properly', () => {
    expect(escapeCsvCell('Cairo, Egypt')).toBe('"Cairo, Egypt"');
    expect(escapeCsvCell('10" LED Panel')).toBe('"10"" LED Panel"');
    expect(escapeCsvCell('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
  });

  it('neutralizes spreadsheet formula-injection prefixes', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+SUM(A1:A5)')).toBe("'+SUM(A1:A5)");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@IMPORTXML()')).toBe("'@IMPORTXML()");
  });

  it('emits UTF-8 BOM and CRLF line endings for Arabic Excel compatibility', () => {
    const csv = buildCsvString(
      ['رقم الطلب', 'Company', 'Amount'],
      [['ORD-0042', 'مصنع الدلتا, مصر', 45000]]
    );

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('رقم الطلب,Company,Amount\r\n');
    expect(csv).toContain('ORD-0042,"مصنع الدلتا, مصر",45000\r\n');
  });
});
