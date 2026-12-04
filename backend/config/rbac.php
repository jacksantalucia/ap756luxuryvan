<?php

/*
 * Permission catalogue for the back office. The keys are checked by the
 * `perm:` middleware on every admin route; roles store a subset of them.
 * Groups/labels are what the IT "User Matrix" screen shows.
 */
return [
    'groups' => [
        ['key' => 'dashboard', 'label' => 'แดชบอร์ด', 'permissions' => [
            'dashboard.view' => 'ดูแดชบอร์ด',
        ]],
        ['key' => 'orders', 'label' => 'คำสั่งจอง', 'permissions' => [
            'orders.view' => 'ดูรายการจอง',
            'orders.review' => 'ตรวจ/ยืนยันราคา',
            'orders.manage' => 'เปลี่ยนสถานะ ยกเลิก บันทึกรับเงิน',
        ]],
        ['key' => 'customers', 'label' => 'ลูกค้า', 'permissions' => [
            'customers.view' => 'ดูข้อมูลลูกค้า',
            'customers.manage' => 'เพิ่ม/แก้ไขลูกค้า',
        ]],
        ['key' => 'dispatch', 'label' => 'จัดคิวรถ', 'permissions' => [
            'dispatch.view' => 'ดูปฏิทินคิวรถ',
            'dispatch.assign' => 'มอบหมายงานคนขับ',
            'drivers.view' => 'ดูข้อมูลคนขับ',
            'drivers.manage' => 'เพิ่ม/แก้ไขคนขับ',
        ]],
        ['key' => 'omni', 'label' => 'Omnichannel', 'permissions' => [
            'omni.view' => 'ดูกล่องข้อความรวม',
            'omni.reply' => 'ตอบแชท มอบหมาย ผูกลูกค้า/การจอง',
            'omni.manage' => 'ตั้งค่าช่องทาง ข้อความแจ้งเตือน และ AI Chatbot',
            'omni.tickets' => 'ดูและจัดการ Ticket จากแชท (ออเดอร์ใหม่ / ส่งต่อจากบอท)',
        ]],
        ['key' => 'agents', 'label' => 'Agent / ค่าคอม', 'permissions' => [
            'agents.view' => 'ดูข้อมูล agent และค่าคอม',
            'agents.manage' => 'อนุมัติ/ระงับ agent ตั้งอัตราค่าคอม ผูก agent กับการจอง',
            'commissions.approve' => 'อนุมัติค่าคอม',
            'commissions.pay' => 'สร้างรอบจ่าย บันทึกการโอน ดูเลขบัญชีเต็ม',
        ]],
        ['key' => 'cms', 'label' => 'เนื้อหาเว็บไซต์', 'permissions' => [
            'cms.manage' => 'จัดการรถ ราคา เนื้อหา ข้อมูลติดต่อ',
        ]],
        ['key' => 'finance', 'label' => 'การเงิน/บัญชี', 'permissions' => [
            'finance.view' => 'ดูรายงานการเงิน',
            'finance.manage' => 'บันทึกค่าใช้จ่าย',
            'finance.export' => 'ส่งออก Excel/CSV/PDF',
        ]],
        ['key' => 'driver', 'label' => 'คนขับรถ', 'permissions' => [
            'driver.portal' => 'ใช้ Driver Portal (เฉพาะบัญชีคนขับ)',
        ]],
        ['key' => 'it', 'label' => 'IT / ระบบ', 'permissions' => [
            'users.manage' => 'จัดการผู้ใช้งาน',
            'roles.manage' => 'แก้ไข User Matrix (สิทธิ์)',
            'audit.view' => 'ดูประวัติการใช้งาน',
            'system.view' => 'ดูสถานะระบบ',
        ]],
    ],

    // Built-in roles created by the seeder. `*` = every permission (always, even new ones).
    'roles' => [
        'it_admin' => ['name' => 'IT Admin', 'description' => 'ผู้ดูแลระบบ เข้าถึงได้ทุกส่วน', 'permissions' => ['*']],
        'manager' => ['name' => 'ผู้จัดการ', 'description' => 'ดูแลงานทั้งหมด ยกเว้นตั้งค่าระบบ', 'permissions' => [
            'dashboard.view', 'orders.view', 'orders.review', 'orders.manage', 'customers.view', 'customers.manage',
            'dispatch.view', 'dispatch.assign', 'drivers.view', 'drivers.manage', 'cms.manage',
            'finance.view', 'finance.manage', 'finance.export', 'audit.view',
            'omni.view', 'omni.reply', 'omni.manage', 'omni.tickets',
            'agents.view', 'agents.manage', 'commissions.approve',
        ]],
        'sales' => ['name' => 'ฝ่ายขาย/รับจอง', 'description' => 'ตรวจราคาและดูแลลูกค้า', 'permissions' => [
            'dashboard.view', 'orders.view', 'orders.review', 'orders.manage', 'customers.view', 'customers.manage', 'dispatch.view',
            'omni.view', 'omni.reply', 'omni.tickets', 'agents.view',
        ]],
        'dispatcher' => ['name' => 'ฝ่ายจัดคิวรถ', 'description' => 'จัดคิวและมอบหมายคนขับ', 'permissions' => [
            'dashboard.view', 'orders.view', 'customers.view', 'dispatch.view', 'dispatch.assign', 'drivers.view', 'drivers.manage',
            'omni.view', 'omni.reply', 'omni.tickets',
        ]],
        'accountant' => ['name' => 'ฝ่ายบัญชี', 'description' => 'รายงานการเงิน ภาษี ค่าใช้จ่าย', 'permissions' => [
            'dashboard.view', 'orders.view', 'customers.view', 'finance.view', 'finance.manage', 'finance.export',
            'agents.view', 'commissions.pay',
        ]],
        'content_editor' => ['name' => 'ผู้ดูแลเนื้อหา', 'description' => 'แก้ไขเนื้อหาเว็บไซต์', 'permissions' => [
            'dashboard.view', 'cms.manage',
        ]],
        'driver' => ['name' => 'คนขับรถ', 'description' => 'เข้าได้เฉพาะ Driver Portal', 'permissions' => ['driver.portal']],
    ],

    'session_hours' => (int) env('ADMIN_SESSION_HOURS', 12),
    // URL prefix of the admin API under /api. Set a random value in production
    // (and the same ADMIN_API_PREFIX in the frontend) so the API is not at /api/admin.
    'api_prefix' => trim((string) env('ADMIN_API_PREFIX', 'admin'), '/') ?: 'admin',
    'cookie' => 'ap756_admin',
];
