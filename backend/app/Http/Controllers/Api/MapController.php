<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\MapLinkParser;
use Illuminate\Http\Request;

class MapController extends Controller
{
    /** Turns a pasted Google Maps link into coordinates for the pin preview. */
    public function resolve(Request $request, MapLinkParser $parser)
    {
        $data = $request->validate(['url' => ['required', 'string', 'max:2000']]);

        $result = $parser->parse($data['url']);
        if (! $result) {
            return response()->json([
                'message' => __('อ่านพิกัดจากลิงก์ไม่ได้ กรุณาคัดลอกลิงก์ "แชร์" จาก Google Maps อีกครั้ง'),
            ], 422);
        }

        return response()->json($result);
    }
}
