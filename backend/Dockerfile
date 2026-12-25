FROM php:8.3-cli

# gd: needed by the Excel and PDF reports.
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev libzip-dev libpng-dev libjpeg-dev libfreetype6-dev unzip git \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install pdo_pgsql zip bcmath gd \
    && rm -rf /var/lib/apt/lists/*

# Phone photos (trip evidence, receipts) are up to 8 MB; PHP's default limit is 2 MB.
RUN printf 'upload_max_filesize=12M\npost_max_size=16M\n' > /usr/local/etc/php/conf.d/uploads.ini

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-interaction --no-scripts --no-autoloader --prefer-dist

COPY . .
RUN composer dump-autoload --optimize && chmod -R 777 storage bootstrap/cache

EXPOSE 8000
CMD ["sh", "-c", "[ -f .env ] || cp .env.example .env; grep -q '^APP_KEY=base64' .env || php artisan key:generate --force; php artisan migrate --force --seed && (php artisan schedule:work >/dev/null 2>&1 &) && php artisan serve --host=0.0.0.0 --port=8000"]
