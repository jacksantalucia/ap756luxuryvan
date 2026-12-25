<?php

// Friendlier English for the rules of the customer website; the framework has the rest.
return [
    'required' => 'Please enter the :attribute.',
    'required_unless' => 'Please enter the :attribute.',
    'email' => 'Please enter a valid :attribute.',
    'exists' => 'The chosen :attribute was not found.',
    'in' => 'The chosen :attribute is not valid.',
    'regex' => 'The :attribute is not in the right format.',
    'max' => ['string' => 'The :attribute must not be longer than :max characters.'],
    'min' => ['string' => 'The :attribute must have at least :min characters.'],

    'attributes' => [
        'url' => 'link', 'note' => 'note', 'line_id' => 'LINE ID', 'method' => 'payment method', 'plan' => 'payment plan', 'type' => 'applicant type',
        'service_type' => 'service', 'rental_type' => 'type of hire', 'pickup_map_url' => 'pickup map link', 'dropoff_map_url' => 'drop-off map link',
    ],
];
