<?php

namespace App\Services;

use Mpdf\Mpdf;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Writes one report table as CSV, Excel (.xlsx) or PDF.
 *
 * $table = [
 *   'title' => string, 'subtitle' => string,
 *   'columns' => [['key' => .., 'label' => .., 'type' => 'text'|'money'|'int']],
 *   'rows' => array<array>, 'totals' => array (same keys, optional),
 * ]
 */
class ReportExporter
{
    public function download(array $table, string $format, string $filename): StreamedResponse
    {
        return match ($format) {
            'csv' => $this->csv($table, "$filename.csv"),
            'xlsx' => $this->xlsx($table, "$filename.xlsx"),
            'pdf' => $this->pdf($table, "$filename.pdf"),
        };
    }

    private function cell(array $col, $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }

        return match ($col['type'] ?? 'text') {
            'money' => number_format((float) $value, 2),
            'int' => number_format((float) $value),
            default => (string) $value,
        };
    }

    private function csv(array $t, string $name): StreamedResponse
    {
        return response()->streamDownload(function () use ($t) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel shows Thai correctly
            fputcsv($out, [$t['title']]);
            fputcsv($out, [$t['subtitle']]);
            fputcsv($out, []);
            fputcsv($out, array_column($t['columns'], 'label'));
            foreach ($t['rows'] as $row) {
                // Plain numbers (no thousands separators) so spreadsheets can sum them.
                fputcsv($out, array_map(fn ($c) => $this->safe($row[$c['key']] ?? ''), $t['columns']));
            }
            if (! empty($t['totals'])) {
                fputcsv($out, array_map(fn ($c) => $this->safe($t['totals'][$c['key']] ?? ''), $t['columns']));
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Prevent CSV/Excel formula injection from user-entered text. */
    private function safe($v)
    {
        return is_string($v) && $v !== '' && in_array($v[0], ['=', '+', '-', '@', "\t", "\r"], true) && ! is_numeric($v) ? "'".$v : $v;
    }

    private function xlsx(array $t, string $name): StreamedResponse
    {
        $book = new Spreadsheet;
        $sheet = $book->getActiveSheet();
        $sheet->setTitle(mb_substr(preg_replace('/[\\\\\/\?\*\[\]:]/', '', $t['sheet'] ?? 'Report'), 0, 31));
        $n = count($t['columns']);
        $last = \PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($n);

        $sheet->setCellValue('A1', $t['title']);
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14)->getColor()->setRGB('C8102E');
        $sheet->setCellValue('A2', $t['subtitle']);
        $sheet->getStyle('A2')->getFont()->getColor()->setRGB('666666');

        $r = 4;
        foreach ($t['columns'] as $i => $c) {
            $sheet->setCellValue([$i + 1, $r], $c['label']);
        }
        $sheet->getStyle("A$r:$last$r")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'C8102E']],
            'alignment' => ['vertical' => Alignment::VERTICAL_CENTER],
        ]);
        $sheet->freezePane('A5');

        foreach ($t['rows'] as $row) {
            $r++;
            foreach ($t['columns'] as $i => $c) {
                $v = $row[$c['key']] ?? null;
                if (in_array($c['type'] ?? 'text', ['money', 'int'], true) && $v !== null && $v !== '') {
                    $sheet->setCellValue([$i + 1, $r], (float) $v);
                } else {
                    $sheet->setCellValueExplicit([$i + 1, $r], (string) ($v ?? ''), \PhpOffice\PhpSpreadsheet\Cell\DataType::TYPE_STRING);
                }
            }
        }
        if (! empty($t['totals'])) {
            $r++;
            foreach ($t['columns'] as $i => $c) {
                $v = $t['totals'][$c['key']] ?? null;
                if ($v !== null) {
                    is_numeric($v) ? $sheet->setCellValue([$i + 1, $r], (float) $v) : $sheet->setCellValue([$i + 1, $r], $v);
                }
            }
            $sheet->getStyle("A$r:$last$r")->applyFromArray([
                'font' => ['bold' => true],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => 'FDECEF']],
            ]);
        }
        foreach ($t['columns'] as $i => $c) {
            $col = \PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($i + 1);
            if (($c['type'] ?? 'text') === 'money') {
                $sheet->getStyle("{$col}5:{$col}$r")->getNumberFormat()->setFormatCode('#,##0.00');
            } elseif (($c['type'] ?? 'text') === 'int') {
                $sheet->getStyle("{$col}5:{$col}$r")->getNumberFormat()->setFormatCode('#,##0');
            }
            $sheet->getColumnDimension($col)->setAutoSize(true);
        }

        return response()->streamDownload(function () use ($book) {
            (new Xlsx($book))->save('php://output');
        }, $name, ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
    }

    private function pdf(array $t, string $name): StreamedResponse
    {
        $tmp = storage_path('app/mpdf');
        if (! is_dir($tmp)) {
            mkdir($tmp, 0775, true);
        }
        $mpdf = new Mpdf([
            'mode' => 'utf-8',
            'format' => count($t['columns']) > 6 ? 'A4-L' : 'A4',
            'default_font' => 'garuda', // Thai font bundled with mPDF
            'tempDir' => $tmp,
            'margin_left' => 10, 'margin_right' => 10, 'margin_top' => 12, 'margin_bottom' => 14,
        ]);
        $mpdf->autoScriptToLang = true;
        $mpdf->autoLangToFont = true;
        $mpdf->SetTitle($t['title']);
        $mpdf->SetFooter('AP756 Luxury Van|{PAGENO}/{nbpg}|พิมพ์ '.now()->timezone(config('app.timezone'))->format('d/m/Y H:i'));

        $e = fn ($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
        $num = fn ($c) => in_array($c['type'] ?? 'text', ['money', 'int'], true);
        $html = '<style>
            body{font-family:garuda;font-size:9pt;color:#222}
            h1{font-size:15pt;color:#c8102e;margin:0 0 2px}
            .sub{color:#666;margin-bottom:10px}
            table{width:100%;border-collapse:collapse}
            th{background:#c8102e;color:#fff;padding:5px 6px;text-align:left;font-weight:bold}
            td{padding:4px 6px;border-bottom:0.5px solid #e5e5e5}
            tr.alt td{background:#fafafa}
            .r{text-align:right}
            tr.tot td{font-weight:bold;background:#fdecef;border-top:1px solid #c8102e}
        </style>';
        $html .= '<h1>'.$e($t['title']).'</h1><div class="sub">'.$e($t['subtitle']).'</div><table><thead><tr>';
        foreach ($t['columns'] as $c) {
            $html .= '<th'.($num($c) ? ' class="r"' : '').'>'.$e($c['label']).'</th>';
        }
        $html .= '</tr></thead><tbody>';
        foreach (array_values($t['rows']) as $i => $row) {
            $html .= '<tr'.($i % 2 ? ' class="alt"' : '').'>';
            foreach ($t['columns'] as $c) {
                $html .= '<td'.($num($c) ? ' class="r"' : '').'>'.$e($this->cell($c, $row[$c['key']] ?? null)).'</td>';
            }
            $html .= '</tr>';
        }
        if (! $t['rows']) {
            $html .= '<tr><td colspan="'.count($t['columns']).'" style="text-align:center;color:#888;padding:16px">ไม่มีข้อมูลในช่วงเวลานี้</td></tr>';
        }
        if (! empty($t['totals'])) {
            $html .= '<tr class="tot">';
            foreach ($t['columns'] as $c) {
                $v = $t['totals'][$c['key']] ?? '';
                $html .= '<td'.($num($c) ? ' class="r"' : '').'>'.$e(is_numeric($v) ? $this->cell($c, $v) : $v).'</td>';
            }
            $html .= '</tr>';
        }
        $html .= '</tbody></table>';
        $mpdf->WriteHTML($html);
        $bytes = $mpdf->Output('', 'S');

        return response()->streamDownload(fn () => print($bytes), $name, ['Content-Type' => 'application/pdf']);
    }
}
