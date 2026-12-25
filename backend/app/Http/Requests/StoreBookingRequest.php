<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreBookingRequest extends FormRequest
{
    use TripRules;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        // Normalise "089-448-4888" / "+66 89 448 4888" → "0894484888"
        $phone = $this->input('phone');
        $phone = is_string($phone) ? preg_replace('/[^\d+]/', '', $phone) : '';
        if (str_starts_with($phone, '+66')) {
            $phone = '0'.substr($phone, 3);
        }
        $this->merge(['phone' => $phone]);
    }

    public function rules(): array
    {
        $rules = $this->tripRules();
        $rules['pickup_at'][] = 'after:'.now()->addHours(2)->toDateTimeString();

        return [
            ...$rules,
            'vehicle' => ['required', 'string', 'exists:vehicles,slug'],
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'regex:/^(0\d{8,9}|\+\d{8,15})$/'],
            'pickup_address' => ['required', 'string', 'max:255'],
            'dropoff_address' => ['required', 'string', 'max:255'],
            'note' => ['nullable', 'string', 'max:1000'],
            'agent_ref' => ['nullable', 'string', 'max:20'], // Agent Program code from a referral link
            'channel' => ['nullable', 'string', 'max:20'], // from ?ch=line in the link the customer came with
        ];
    }

    public function messages(): array
    {
        return [
            'pickup_at.after' => __('กรุณาจองล่วงหน้าอย่างน้อย 2 ชั่วโมง'),
            'pickup_at.before' => __('จองล่วงหน้าได้ไม่เกิน 2 ปี'),
            'phone.regex' => __('รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง'),
        ];
    }
}
