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
            'translations' => $i->translations(),
        ]);

        return response()->json([
            'contact' => Setting::get('contact'),
            'hero' => Setting::get('hero'),
            'thai_journey' => self::journey(),
            'announcements' => $pick('announcement'),
            'promotions' => $pick('promotion'),
            'faqs' => $pick('faq'),
        ])->header('Cache-Control', 'public, max-age=60');
    }

    /** Only the scenes to show, in order; an empty list hides the band. */
    private static function journey(): array
    {
        $j = Setting::get('thai_journey');
        if (! $j['enabled']) {
            return ['scenes' => []];
        }

        return ['scenes' => collect($j['scenes'])->where('enabled', true)->map(fn ($s) => collect($s)->except('enabled')->all())->values()->all()];
    }
}
