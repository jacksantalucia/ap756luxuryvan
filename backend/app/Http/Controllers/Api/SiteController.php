<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CmsItem;
use App\Models\Setting;

/** Public site content managed in the CMS. */
class SiteController extends Controller
{
    public function show()
    {
        $items = CmsItem::live()->get();
        $pick = fn ($type) => $items->where('type', $type)->values()->map(fn (CmsItem $i) => [
            'id' => $i->id, 'title' => $i->title, 'body' => $i->body, 'link_url' => $i->link_url, 'image_url' => $i->image_url,
        ]);

        return response()->json([
            'contact' => Setting::get('contact'),
            'hero' => Setting::get('hero'),
            'announcements' => $pick('announcement'),
            'promotions' => $pick('promotion'),
            'faqs' => $pick('faq'),
        ])->header('Cache-Control', 'public, max-age=60');
    }
}
