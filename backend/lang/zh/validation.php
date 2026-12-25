<?php

// Simplified Chinese for the rules of the customer website. The back office and the Driver Portal are in Thai only.
return [
    'accepted' => '请接受:attribute',
    'after' => ':attribute必须晚于:date',
    'array' => ':attribute不正确',
    'before' => ':attribute必须早于:date',
    'boolean' => ':attribute不正确',
    'date' => ':attribute不是有效的日期',
    'email' => '请填写正确的:attribute',
    'exists' => '找不到所选的:attribute',
    'in' => '所选的:attribute不正确',
    'integer' => ':attribute必须是整数',
    'max' => [
        'numeric' => ':attribute不能大于 :max',
        'string' => ':attribute不能超过 :max 个字符',
        'array' => ':attribute不能超过 :max 项',
    ],
    'min' => [
        'numeric' => ':attribute不能小于 :min',
        'string' => ':attribute至少需要 :min 个字符',
        'array' => ':attribute至少需要 :min 项',
    ],
    'numeric' => ':attribute必须是数字',
    'regex' => ':attribute格式不正确',
    'required' => '请填写:attribute',
    'required_unless' => '请填写:attribute',
    'string' => ':attribute必须是文字',

    'attributes' => [
        'url' => '链接', 'note' => '备注', 'line_id' => 'LINE ID', 'method' => '付款方式', 'plan' => '付款方案', 'type' => '申请人类型',
        'service_type' => '服务类型', 'rental_type' => '租车方式', 'pickup_map_url' => '上车地点地图链接', 'dropoff_map_url' => '下车地点地图链接',
    ],
];
