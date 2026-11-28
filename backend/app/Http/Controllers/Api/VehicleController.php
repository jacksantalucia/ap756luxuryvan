<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\VehicleResource;
use App\Models\Vehicle;

class VehicleController extends Controller
{
    public function index()
    {
        return VehicleResource::collection(
            Vehicle::where('is_active', true)->orderBy('sort')->get()
        );
    }

    public function show(Vehicle $vehicle)
    {
        abort_unless($vehicle->is_active, 404);

        return new VehicleResource($vehicle);
    }
}
