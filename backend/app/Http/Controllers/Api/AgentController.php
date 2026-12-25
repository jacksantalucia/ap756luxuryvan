<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\Setting;
use App\Services\AgentCommissions;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Public side of the Agent Program: the application form and referral-code lookup. */
class AgentController extends Controller
{
    public function program()
    {
        $p = Setting::get('agent_program');

        return response()->json(['enabled' => (bool) $p['enabled'], 'default_rate' => (float) $p['default_rate'], 'cookie_days' => (int) $p['cookie_days']]);
    }

    public function apply(Request $request)
    {
        if (! Setting::get('agent_program')['enabled']) {
            return response()->json(['message' => __('ขณะนี้ปิดรับสมัคร agent')], 422);
        }
        $phone = $request->input('phone');
        $request->merge(['phone' => is_string($phone) ? Agent::phoneKey($phone) : null]);
        $data = $request->validate([
            'type' => ['required', Rule::in(['person', 'company'])],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'contact_name' => ['nullable', 'string', 'max:120'],
            'phone' => ['required', 'regex:/^0\d{8,9}$/'],
            'email' => ['nullable', 'email', 'max:150'],
            'line_id' => ['nullable', 'string', 'max:60'],
            'tax_id' => ['required', 'regex:/^\d{13}$/'],
            'address' => ['required', 'string', 'max:500'],
            'bank_name' => ['required', 'string', 'max:60'],
            'bank_account_no' => ['required', 'regex:/^[\d\- ]{8,20}$/'],
            'bank_account_name' => ['required', 'string', 'max:150'],
            'accept_terms' => ['accepted'],
        ], array_map(fn (string $text) => __($text), [
            'phone.regex' => 'กรุณากรอกเบอร์โทร 9–10 หลัก',
            'tax_id.regex' => 'เลขประจำตัวผู้เสียภาษีต้องมี 13 หลัก',
            'bank_account_no.regex' => 'เลขบัญชีไม่ถูกต้อง',
            'accept_terms.accepted' => 'กรุณายอมรับเงื่อนไขและนโยบายความเป็นส่วนตัว',
        ]), array_map(fn (string $text) => __($text), [
            'name' => 'ชื่อ', 'phone' => 'เบอร์โทร', 'email' => 'อีเมล', 'tax_id' => 'เลขประจำตัวผู้เสียภาษี', 'address' => 'ที่อยู่',
            'bank_name' => 'ธนาคาร', 'bank_account_no' => 'เลขบัญชี', 'bank_account_name' => 'ชื่อบัญชี', 'contact_name' => 'ชื่อผู้ติดต่อ',
        ]));

        $existing = Agent::where('phone', $data['phone'])->whereIn('status', ['pending', 'active', 'suspended'])->first();
        if ($existing) {
            return response()->json(['message' => $existing->status === 'pending'
                ? __('เบอร์นี้สมัครไว้แล้ว อยู่ระหว่างรอการอนุมัติ')
                : __('เบอร์นี้เป็น agent อยู่แล้ว ติดต่อทีมงานหากต้องการแก้ไขข้อมูล')], 422);
        }

        unset($data['accept_terms']);
        $data['bank_account_no'] = preg_replace('/\D/', '', $data['bank_account_no']);
        Agent::create($data + ['status' => 'pending', 'accepted_terms_at' => now()]);

        return response()->json(['message' => __('ส่งใบสมัครแล้ว ทีมงานจะติดต่อกลับภายใน 1–2 วันทำการ')], 201);
    }

    /** Whether a referral code is valid, for the "แนะนำโดย …" line on the booking form. Reveals only the display name. */
    public function ref(string $code, AgentCommissions $agents)
    {
        $a = $agents->resolve($code);

        return response()->json($a ? ['valid' => true, 'code' => $a->code, 'name' => $a->name, 'days' => (int) Setting::get('agent_program')['cookie_days']] : ['valid' => false]);
    }
}
