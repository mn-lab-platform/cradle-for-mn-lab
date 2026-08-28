FROM php:8.2-apache
RUN apt-get update && apt-get install -y \
        ca-certificates unzip libzip-dev libonig-dev libcurl4-openssl-dev libxml2-dev \
    && update-ca-certificates \
    && docker-php-ext-install zip curl mbstring xml \
    && a2enmod rewrite \
    && rm -rf /var/lib/apt/lists/*
ENV APACHE_DOCUMENT_ROOT=/opt/cradle/public_html
RUN sed -ri -e "s!/var/www/html!\${APACHE_DOCUMENT_ROOT}!g" /etc/apache2/sites-available/*.conf \
    && sed -ri -e "s!/var/www/!\${APACHE_DOCUMENT_ROOT}/!g" /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf
WORKDIR /opt/cradle
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1
COPY . .
RUN find packages/magnustools/classes -name '*.php' -exec sed -i '1s/^\xEF\xBB\xBF//' {} + \
    && composer install --no-interaction --no-dev --no-scripts \
    && test -f vendor/autoload.php \
    && php -d error_reporting=E_ERROR -r "require 'vendor/autoload.php'; \$w=new Toolforge\\Widar('cradle'); if(!\$w->oa) {fwrite(STDERR,\$w->oauth_init_error.PHP_EOL); exit(1);} echo 'ok'.PHP_EOL;" \
    && mkdir -p /data/project/cradle \
    && cp oauth.ini /data/project/cradle/oauth.ini \
    && chown -R www-data:www-data /opt/cradle /data/project/cradle
