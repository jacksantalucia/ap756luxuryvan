<?php

use App\Http\Controllers\Admin\AgentController;
use App\Http\Controllers\Admin\AuthController;
use App\Http\Controllers\Admin\CmsController;
use App\Http\Controllers\Admin\CustomerController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\DispatchController;
use App\Http\Controllers\Admin\DriverCashController;
use App\Http\Controllers\Admin\DriverController;
use App\Http\Controllers\Admin\ExpenseController;
use App\Http\Controllers\Admin\OmniController;
use App\Http\Controllers\Admin\OrderController;
use App\Http\Controllers\Admin\ReportController;
use App\Http\Controllers\Admin\RoleController;
use App\Http\Controllers\Admin\SystemController;
use App\Http\Controllers\Admin\UserController;
use App\Http\Controllers\Admin\WorkDayController;
use Illuminate\Support\Facades\Route;

/*
 * Back office API, mounted at /api/admin. Every route except login needs a
 * staff session ("admin" middleware); "perm:x" enforces RBAC per endpoint.
 */

Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:20,1,admin-login')->name('admin.login');

Route::middleware('admin')->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me'])->name('admin.auth.me');
    Route::post('/auth/logout', [AuthController::class, 'logout'])->name('admin.auth.logout');
    Route::post('/auth/password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1,admin-password')->name('admin.auth.password');

    Route::get('/dashboard', [DashboardController::class, 'index'])->middleware('perm:dashboard.view');

    // Orders & pricing confirmation
    Route::get('/orders', [OrderController::class, 'index'])->middleware('perm:orders.view');
    Route::get('/orders/{booking:code}', [OrderController::class, 'show'])->middleware('perm:orders.view,dispatch.view');
    Route::post('/orders/{booking:code}/review', [OrderController::class, 'review'])->middleware('perm:orders.review');
    Route::post('/orders/{booking:code}/status', [OrderController::class, 'updateStatus'])->middleware('perm:orders.manage');
    Route::post('/orders/{booking:code}/payments', [OrderController::class, 'recordPayment'])->middleware('perm:orders.manage');
    Route::post('/orders/{booking:code}/customer-link', [OrderController::class, 'renewLink'])->middleware('perm:orders.manage');
    Route::post('/orders/{booking:code}/note', [OrderController::class, 'note'])->middleware('perm:orders.review,orders.manage');
    Route::put('/orders/{booking:code}/agent', [AgentController::class, 'assignToOrder'])->middleware('perm:agents.manage');

    // Agent Program
    Route::get('/agents/summary', [AgentController::class, 'summary'])->middleware('perm:agents.view');
    Route::get('/agents/options', [AgentController::class, 'options'])->middleware('perm:agents.manage');
    Route::put('/agents/program', [AgentController::class, 'updateProgram'])->middleware('perm:agents.manage');
    Route::get('/agents', [AgentController::class, 'index'])->middleware('perm:agents.view');
    Route::get('/agents/{agent}', [AgentController::class, 'show'])->whereNumber('agent')->middleware('perm:agents.view');
    Route::put('/agents/{agent}', [AgentController::class, 'update'])->whereNumber('agent')->middleware('perm:agents.manage');
    Route::get('/commissions', [AgentController::class, 'commissions'])->middleware('perm:agents.view');
    Route::post('/commissions/approve', [AgentController::class, 'approve'])->middleware('perm:commissions.approve');
    Route::post('/commissions/{commission}/void', [AgentController::class, 'void'])->middleware('perm:commissions.approve');
    Route::get('/payouts', [AgentController::class, 'payouts'])->middleware('perm:agents.view');
    Route::post('/payouts', [AgentController::class, 'createPayouts'])->middleware('perm:commissions.pay');
    Route::post('/payouts/{payout}/paid', [AgentController::class, 'markPaid'])->middleware('perm:commissions.pay');
    Route::get('/payouts/{payout}/export', [AgentController::class, 'exportPayout'])->middleware('perm:commissions.pay');
    Route::get('/orders/{booking:code}/media/{media}', [OrderController::class, 'media'])->middleware('perm:orders.view,dispatch.view');

    // Driver Portal accounts, timesheets (OT) and rules
    Route::post('/drivers/{driver}/account', [DriverController::class, 'account'])->middleware('perm:drivers.manage');
    Route::delete('/drivers/{driver}/account', [DriverController::class, 'disableAccount'])->middleware('perm:drivers.manage');
    Route::get('/work-days', [WorkDayController::class, 'index'])->middleware('perm:drivers.manage,drivers.view');
    Route::put('/work-days/{workDay}', [WorkDayController::class, 'update'])->middleware('perm:drivers.manage');
    Route::post('/work-days/{workDay}/review', [WorkDayController::class, 'review'])->middleware('perm:drivers.manage');
    Route::get('/driver-rules', [WorkDayController::class, 'rules'])->middleware('perm:drivers.manage,drivers.view');
    Route::put('/driver-rules', [WorkDayController::class, 'updateRules'])->middleware('perm:drivers.manage');

    // Customers
    Route::get('/customers', [CustomerController::class, 'index'])->middleware('perm:customers.view');
    Route::get('/customers/{id}', [CustomerController::class, 'show'])->whereNumber('id')->middleware('perm:customers.view');
    Route::post('/customers', [CustomerController::class, 'store'])->middleware('perm:customers.manage');
    Route::put('/customers/{customer}', [CustomerController::class, 'update'])->middleware('perm:customers.manage');
    Route::delete('/customers/{customer}', [CustomerController::class, 'destroy'])->middleware('perm:customers.manage');

    // Smart dispatch & drivers
    Route::get('/dispatch/calendar', [DispatchController::class, 'calendar'])->middleware('perm:dispatch.view');
    Route::get('/dispatch/{booking:code}/suggest', [DispatchController::class, 'suggest'])->middleware('perm:dispatch.view');
    Route::post('/dispatch/{booking:code}/assign', [DispatchController::class, 'assign'])->middleware('perm:dispatch.assign');
    Route::get('/drivers', [DriverController::class, 'index'])->middleware('perm:drivers.view,dispatch.view');
    Route::get('/drivers/{driver}', [DriverController::class, 'show'])->middleware('perm:drivers.view');
    Route::post('/drivers', [DriverController::class, 'store'])->middleware('perm:drivers.manage');
    Route::put('/drivers/{driver}', [DriverController::class, 'update'])->middleware('perm:drivers.manage');
    Route::delete('/drivers/{driver}', [DriverController::class, 'destroy'])->middleware('perm:drivers.manage');

    // Omnichannel: unified inbox + customer notifications
    Route::prefix('omni')->group(function () {
        Route::get('/summary', [OmniController::class, 'summary'])->middleware('perm:omni.view');
        Route::get('/conversations', [OmniController::class, 'index'])->middleware('perm:omni.view');
        Route::post('/conversations', [OmniController::class, 'start'])->middleware('perm:omni.reply');
        Route::get('/conversations/{conversation}', [OmniController::class, 'show'])->middleware('perm:omni.view');
        Route::put('/conversations/{conversation}', [OmniController::class, 'update'])->middleware('perm:omni.reply');
        Route::post('/conversations/{conversation}/messages', [OmniController::class, 'reply'])->middleware('perm:omni.reply');
        Route::post('/conversations/{conversation}/link', [OmniController::class, 'sendLink'])->middleware('perm:omni.reply');
        Route::post('/conversations/{conversation}/customer', [OmniController::class, 'createCustomer'])->middleware('perm:omni.reply');
        Route::get('/agents', [OmniController::class, 'agents'])->middleware('perm:omni.view');
        Route::get('/customers', [OmniController::class, 'customers'])->middleware('perm:omni.reply');
        Route::get('/notifications', [OmniController::class, 'notifications'])->middleware('perm:omni.view');
        Route::get('/settings', [OmniController::class, 'settings'])->middleware('perm:omni.view');
        Route::put('/settings', [OmniController::class, 'updateSettings'])->middleware('perm:omni.manage');
        Route::post('/simulate', [OmniController::class, 'simulate'])->middleware('perm:omni.manage');
        Route::get('/ai-settings', [OmniController::class, 'aiSettings'])->middleware('perm:omni.view');
        Route::put('/ai-settings', [OmniController::class, 'updateAiSettings'])->middleware('perm:omni.manage');
        Route::get('/tickets', [OmniController::class, 'tickets'])->middleware('perm:omni.tickets');
        Route::put('/tickets/{ticket}', [OmniController::class, 'updateTicket'])->middleware('perm:omni.tickets');
    });

    // CMS
    Route::middleware('perm:cms.manage')->prefix('cms')->group(function () {
        Route::get('/vehicles', [CmsController::class, 'vehicles']);
        Route::post('/vehicles', [CmsController::class, 'storeVehicle']);
        Route::put('/vehicles/{vehicle}', [CmsController::class, 'updateVehicle']);
        Route::delete('/vehicles/{vehicle}', [CmsController::class, 'destroyVehicle']);
        Route::get('/settings', [CmsController::class, 'settings']);
        Route::put('/settings', [CmsController::class, 'updateSettings']);
        Route::get('/items', [CmsController::class, 'items']);
        Route::post('/items', [CmsController::class, 'storeItem']);
        Route::put('/items/{item}', [CmsController::class, 'updateItem']);
        Route::delete('/items/{item}', [CmsController::class, 'destroyItem']);
    });

    // Finance
    Route::get('/finance/summary', [ReportController::class, 'summary'])->middleware('perm:finance.view');
    Route::get('/finance/export', [ReportController::class, 'export'])->middleware('perm:finance.export');
    Route::get('/expenses', [ExpenseController::class, 'index'])->middleware('perm:finance.view');
    Route::post('/expenses', [ExpenseController::class, 'store'])->middleware('perm:finance.manage');
    // Cash collected by drivers
    Route::get('/driver-cash', [DriverCashController::class, 'index'])->middleware('perm:finance.view,drivers.manage');
    Route::get('/driver-cash/summary', [DriverCashController::class, 'summary'])->middleware('perm:finance.view,drivers.manage');
    Route::post('/driver-cash/drivers/{driver}/receive', [DriverCashController::class, 'receiveFromDriver'])->middleware('perm:finance.manage');
    Route::post('/driver-cash/handovers/{handover}/review', [DriverCashController::class, 'review'])->middleware('perm:finance.manage');
    Route::get('/driver-cash/handovers/{handover}/slip', [DriverCashController::class, 'slip'])->middleware('perm:finance.view,drivers.manage');
    Route::post('/driver-cash/payments/{payment}/void', [DriverCashController::class, 'void'])->middleware('perm:finance.manage');

    Route::put('/expenses/{expense}', [ExpenseController::class, 'update'])->middleware('perm:finance.manage');
    Route::post('/expenses/{expense}/review', [ExpenseController::class, 'review'])->middleware('perm:finance.manage');
    Route::get('/expenses/{expense}/receipt', [ExpenseController::class, 'receipt'])->middleware('perm:finance.view');
    Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy'])->middleware('perm:finance.manage');

    // IT
    Route::get('/it/overview', [SystemController::class, 'overview'])->middleware('perm:system.view');
    Route::get('/it/audit', [SystemController::class, 'audit'])->middleware('perm:audit.view');
    Route::get('/it/sessions', [UserController::class, 'sessions'])->middleware('perm:users.manage');
    Route::delete('/it/sessions/{token}', [UserController::class, 'revokeSession'])->middleware('perm:users.manage');
    Route::middleware('perm:users.manage')->group(function () {
        Route::get('/users', [UserController::class, 'index']);
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{user}', [UserController::class, 'update']);
        Route::post('/users/{user}/reset-password', [UserController::class, 'resetPassword']);
        Route::post('/users/{user}/revoke-sessions', [UserController::class, 'revokeSessions']);
    });
    Route::get('/roles', [RoleController::class, 'index'])->middleware('perm:roles.manage,users.manage');
    Route::middleware('perm:roles.manage')->group(function () {
        Route::post('/roles', [RoleController::class, 'store']);
        Route::put('/roles/{role}', [RoleController::class, 'update']);
        Route::delete('/roles/{role}', [RoleController::class, 'destroy']);
    });
});
