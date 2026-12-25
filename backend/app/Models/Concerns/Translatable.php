<?php

namespace App\Models\Concerns;

/**
 * English and Chinese of a record's texts, entered in the CMS: {"en": {"title": "…"}, "zh": {…}}. The Thai stays in the
 * record's own columns. What is not translated here the website shows in its built-in words, or in Thai.
 */
trait Translatable
{
    public const LANGS = ['en', 'zh'];

    public function initializeTranslatable(): void
    {
        $this->mergeCasts(['translations' => 'array']);
    }

    /** Null also where the column is not there yet: the site keeps working until the migration has run. */
    public function translations(): ?array
    {
        return array_key_exists('translations', $this->getAttributes()) ? $this->getAttribute('translations') : null;
    }

    /** Validation of translations.en.title and so on. $fields: name => rules. */
    public static function translationRules(string $at, array $fields): array
    {
        $rules = [$at => ['nullable', 'array']];
        foreach (self::LANGS as $lang) {
            $rules["$at.$lang"] = ['nullable', 'array'];
            foreach ($fields as $name => $rule) {
                $rules["$at.$lang.$name"] = ['nullable', ...$rule];
            }
        }

        return $rules;
    }

    /** Leaves out what was not filled in; null when nothing was. */
    public static function filledTranslations(?array $t): ?array
    {
        $t = array_filter(array_map(fn ($texts) => array_filter($texts ?? [], fn ($x) => filled($x)), $t ?? []));

        return $t ?: null;
    }
}
