<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Services\FinanceReport;
use App\Services\ReportExporter;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ReportController extends Controller
{
    public const TYPES = [
        'summary' => 'สรุปการเงิน',
        'revenue' => 'รายงานรายได้',
        'expenses' => 'รายงานค่าใช้จ่าย',
        'tax' => 'รายงานภาษี (VAT / หัก ณ ที่จ่าย)',
        'deposits' => 'รายงานเงินมัดจำคงค้าง',
    ];

    private function report(Request $request): FinanceReport
    {
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
        ]);
        abort_if(\Illuminate\Support\Carbon::parse($data['from'])->diffInDays($data['to']) > 732, 422, 'ช่วงวันที่ต้องไม่เกิน 2 ปี');

        return new FinanceReport($data['from'], $data['to']);
    }

    public function summary(Request $request)
    {
        $r = $this->report($request);

        return response()->json([
            'summary' => $r->summary(),
            'series' => $r->series(),
            'revenue' => $r->revenueRows()->sortByDesc('date')->values(),
            'expenses' => $r->expenseRows()->sortByDesc('date')->values(),
            'tax' => $r->taxRows(),
            'deposits' => $r->depositRows(),
        ]);
    }

    public function export(Request $request, ReportExporter $exporter)
    {
        $request->validate([
            'type' => ['required', Rule::in(array_keys(self::TYPES))],
            'format' => ['required', Rule::in(['csv', 'xlsx', 'pdf'])],
        ]);
        $r = $this->report($request);
        $type = $request->query('type');
        $table = $this->table($type, $r);
        $table['subtitle'] = 'ช่วงวันที่ '.$r->from->format('d/m/Y').' – '.$r->to->format('d/m/Y').' · AP756 Luxury Van';

        ActivityLog::record('finance.exported', null, self::TYPES[$type].' ('.strtoupper($request->query('format')).')', ['from' => $r->from->toDateString(), 'to' => $r->to->toDateString()]);

        return $exporter->download($table, $request->query('format'), "ap756-{$type}-{$r->from->format('Ymd')}-{$r->to->format('Ymd')}");
    }

    private function table(string $type, FinanceReport $r): array
    {
        $m = fn ($key, $label) => ['key' => $key, 'label' => $label, 'type' => 'money'];
        $t = fn ($key, $label) => ['key' => $key, 'label' => $label, 'type' => 'text'];

        switch ($type) {
            case 'revenue':
                $rows = $r->revenueRows();

                return ['title' => self::TYPES[$type], 'sheet' => 'Revenue', 'rows' => $rows->all(),
                    'columns' => [$t('date', 'วันที่รับเงิน'), $t('code', 'เลขที่จอง'), $t('customer', 'ลูกค้า'), $t('vehicle', 'รถ'), $t('type', 'ประเภท'), $t('method', 'ช่องทาง'), $m('net', 'มูลค่าก่อน VAT'), $m('vat', 'VAT'), $m('amount', 'ยอดรับ')],
                    'totals' => ['date' => 'รวม '.$rows->count().' รายการ', 'net' => $rows->sum('net'), 'vat' => $rows->sum('vat'), 'amount' => $rows->sum('amount')]];
            case 'expenses':
                $rows = $r->expenseRows();

                return ['title' => self::TYPES[$type], 'sheet' => 'Expenses', 'rows' => $rows->all(),
                    'columns' => [$t('date', 'วันที่'), $t('category', 'หมวด'), $t('description', 'รายการ'), $t('vendor', 'ผู้ขาย'), $t('receipt_no', 'เลขที่ใบเสร็จ'), $t('ref', 'อ้างอิง'), $m('net', 'ก่อน VAT'), $m('vat', 'VAT ซื้อ'), $m('wht', 'หัก ณ ที่จ่าย'), $m('amount', 'ยอดรวม')],
                    'totals' => ['date' => 'รวม '.$rows->count().' รายการ', 'net' => $rows->sum('net'), 'vat' => $rows->sum('vat'), 'wht' => $rows->sum('wht'), 'amount' => $rows->sum('amount')]];
            case 'tax':
                $rows = $r->taxRows();

                return ['title' => self::TYPES[$type], 'sheet' => 'Tax', 'rows' => $rows->all(),
                    'columns' => [$t('month', 'เดือน'), $m('sales', 'ยอดขาย (รวม VAT)'), $m('output_vat', 'ภาษีขาย'), $m('purchases', 'ยอดซื้อ (รวม VAT)'), $m('input_vat', 'ภาษีซื้อ'), $m('vat_payable', 'VAT ต้องชำระ'), $m('wht', 'ภาษีหัก ณ ที่จ่าย')],
                    'totals' => ['month' => 'รวม', 'sales' => $rows->sum('sales'), 'output_vat' => $rows->sum('output_vat'), 'purchases' => $rows->sum('purchases'), 'input_vat' => $rows->sum('input_vat'), 'vat_payable' => $rows->sum('vat_payable'), 'wht' => $rows->sum('wht')]];
            case 'deposits':
                $rows = $r->depositRows();

                return ['title' => self::TYPES[$type], 'sheet' => 'Deposits', 'rows' => $rows->all(),
                    'columns' => [$t('code', 'เลขที่จอง'), $t('customer', 'ลูกค้า'), $t('pickup_at', 'วันเดินทาง'), $t('vehicle', 'รถ'), $t('status', 'สถานะ'), $m('total', 'ราคางาน'), $m('paid', 'รับแล้ว'), $m('outstanding', 'คงค้าง')],
                    'totals' => ['code' => 'รวม '.$rows->count().' งาน', 'total' => $rows->sum('total'), 'paid' => $rows->sum('paid'), 'outstanding' => $rows->sum('outstanding')]];
            default:
                $s = $r->summary();
                $rows = [
                    ['item' => 'รายรับ (รวม VAT)', 'amount' => $s['revenue']],
                    ['item' => '  ในจำนวนนี้เป็นเงินมัดจำ', 'amount' => $s['deposits_received']],
                    ['item' => 'ภาษีขาย (VAT)', 'amount' => $s['output_vat']],
                    ['item' => 'รายรับสุทธิก่อน VAT', 'amount' => $s['revenue_net']],
                    ['item' => 'ค่าใช้จ่าย (รวม VAT)', 'amount' => $s['expenses']],
                    ['item' => 'ภาษีซื้อ (VAT)', 'amount' => $s['input_vat']],
                    ['item' => 'ค่าใช้จ่ายสุทธิก่อน VAT', 'amount' => $s['expenses_net']],
                    ['item' => 'กำไรขั้นต้น', 'amount' => $s['gross_profit']],
                    ['item' => 'VAT ต้องนำส่ง (ภาษีขาย − ภาษีซื้อ)', 'amount' => $s['vat_payable']],
                    ['item' => 'ภาษีหัก ณ ที่จ่ายที่ต้องนำส่ง', 'amount' => $s['wht']],
                    ['item' => 'เงินมัดจำ/รับล่วงหน้าคงค้าง', 'amount' => $s['deposits_held']],
                    ['item' => 'ลูกหนี้คงค้าง (งานที่ยืนยันราคาแล้ว)', 'amount' => $s['receivables']],
                    ['item' => 'งานที่ให้บริการเสร็จ (งาน)', 'amount' => $s['trips_completed']],
                ];
                foreach ($s['by_category'] as $c) {
                    $rows[] = ['item' => 'ค่าใช้จ่าย: '.$c['label'], 'amount' => $c['amount']];
                }

                return ['title' => self::TYPES['summary'], 'sheet' => 'Summary', 'rows' => $rows,
                    'columns' => [$t('item', 'รายการ'), $m('amount', 'จำนวนเงิน (บาท)')]];
        }
    }
}
