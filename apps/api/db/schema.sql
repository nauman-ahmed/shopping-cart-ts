-- Tables for the shopping cart API. Money is stored as integer cents.
DROP TABLE IF EXISTS login_failures, refresh_tokens, outbox_events, payments, order_items, orders, cart_items, carts, inventory, products, users CASCADE;
DROP SEQUENCE IF EXISTS cart_ids, cart_item_ids, order_ids, payment_ids, refresh_token_ids;

CREATE TABLE users (
    id            INTEGER PRIMARY KEY,
    name          TEXT    NOT NULL,
    email         TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL -- scrypt$N$r$p$salt$hash, never the password itself
);

-- Refresh tokens rotate on every use; tokens from one login share a family_id.
CREATE SEQUENCE refresh_token_ids;
CREATE TABLE refresh_tokens (
    id          INTEGER     PRIMARY KEY,
    family_id   INTEGER     NOT NULL,
    user_id     INTEGER     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash  TEXT        NOT NULL UNIQUE, -- SHA-256 of the token; the token itself is only in the cookie
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    replaced_by INTEGER
);
CREATE INDEX idx_refresh_tokens_family ON refresh_tokens (family_id);

-- Failed logins of the last 15 minutes, for rate limiting (see LoginThrottle). Never the password.
CREATE TABLE login_failures (
    id        BIGSERIAL   PRIMARY KEY,
    email     TEXT        NOT NULL,
    ip        TEXT        NOT NULL,
    failed_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_login_failures_ip ON login_failures (ip, failed_at);
CREATE INDEX idx_login_failures_email_ip ON login_failures (email, ip, failed_at);

CREATE TABLE products (
    id    INTEGER PRIMARY KEY,
    name  TEXT    NOT NULL,
    price INTEGER NOT NULL CHECK (price >= 0)
);

CREATE TABLE inventory (
    product_id INTEGER PRIMARY KEY REFERENCES products (id),
    available  INTEGER NOT NULL CHECK (available >= 0), -- last line of defence against overselling
    reserved   INTEGER NOT NULL DEFAULT 0 CHECK (reserved >= 0),
    sold       INTEGER NOT NULL DEFAULT 0 CHECK (sold >= 0),
    version    INTEGER NOT NULL DEFAULT 1                -- optimistic locking
);

-- ids are taken from sequences BEFORE insert, so aggregates know their id from the start
CREATE SEQUENCE cart_ids;
CREATE SEQUENCE cart_item_ids;
CREATE SEQUENCE order_ids;
CREATE SEQUENCE payment_ids;

CREATE TABLE carts (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id),
    status  TEXT    NOT NULL CHECK (status IN ('ACTIVE', 'CHECKED_OUT'))
);
-- a user can have many old carts, but only ONE active cart
CREATE UNIQUE INDEX idx_one_active_cart ON carts (user_id) WHERE status = 'ACTIVE';

CREATE TABLE cart_items (
    id         INTEGER PRIMARY KEY,
    cart_id    INTEGER NOT NULL REFERENCES carts (id),
    product_id INTEGER NOT NULL REFERENCES products (id),
    quantity   INTEGER NOT NULL CHECK (quantity > 0),
    UNIQUE (cart_id, product_id)
);

CREATE TABLE orders (
    id         INTEGER     PRIMARY KEY,
    user_id    INTEGER     NOT NULL REFERENCES users (id),
    subtotal   INTEGER     NOT NULL,
    shipping   INTEGER     NOT NULL,
    total      INTEGER     NOT NULL,
    status     TEXT        NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED')),
    created_at TIMESTAMPTZ NOT NULL,
    version    INTEGER     NOT NULL DEFAULT 1 -- optimistic locking (tracked by the repository, not the entity)
);
CREATE INDEX idx_orders_user ON orders (user_id, created_at);

CREATE TABLE order_items (
    id           SERIAL  PRIMARY KEY,
    order_id     INTEGER NOT NULL REFERENCES orders (id),
    product_id   INTEGER NOT NULL REFERENCES products (id),
    product_name TEXT    NOT NULL, -- snapshot at purchase time
    unit_price   INTEGER NOT NULL, -- snapshot at purchase time
    quantity     INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE payments (
    id         INTEGER     PRIMARY KEY,
    order_id   INTEGER     NOT NULL REFERENCES orders (id),
    amount     INTEGER     NOT NULL,
    status     TEXT        NOT NULL CHECK (status IN ('SUCCEEDED', 'FAILED')),
    created_at TIMESTAMPTZ NOT NULL
);

-- transactional outbox: domain events saved in the same transaction as the change
CREATE TABLE outbox_events (
    id           SERIAL      PRIMARY KEY,
    event_name   TEXT        NOT NULL,
    payload      JSONB       NOT NULL,
    occurred_at  TIMESTAMPTZ NOT NULL,
    published_at TIMESTAMPTZ           -- NULL = not yet sent to a message broker
);
CREATE INDEX idx_outbox_unpublished ON outbox_events (published_at, id);

-- demo data
-- demo accounts: anna@example.com / anna-demo-password, ben@example.com / ben-demo-password
INSERT INTO users (id, name, email, password_hash) VALUES
    (25, 'Anna', 'anna@example.com', 'scrypt$16384$8$1$FnOeZleCmwnyrlaoKtnAxQ==$UpL2viwO0C6TPoTlhJ+g2QuqALIP4KGj8oB91TmmMT1V5z5PEg68DJZ67bQcCFrTvKSyoZwKxlNIrzvUm/ueuw=='),
    (26, 'Ben', 'ben@example.com', 'scrypt$16384$8$1$SKgucWLrEiqom8PUG1NWXA==$G9SFr3ZWxvzQYOybzuS6oey4i0hZcWlXHeaXu41NfqUDhQpQvC1upWRjHgyibW1NToX9PBL1I5y2bn+RAS9ZOg==');
INSERT INTO products (id, name, price) VALUES
    (101, 'Wireless Mouse', 2500),
    (102, 'Laptop', 99900),
    (103, 'USB-C Cable', 900);
INSERT INTO inventory (product_id, available) VALUES (101, 50), (102, 1), (103, 0);
