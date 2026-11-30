# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.2.0](https://github.com/isxwor/vendure-plugins/compare/vendure-plugin-passkey-auth%400.1.1...vendure-plugin-passkey-auth%400.2.0) (2026-11-30)

### Bug Fixes

* **passkey-auth:** register the passkey strategy only once ([b6b93de](https://github.com/isxwor/vendure-plugins/commit/b6b93debcdb59de136f83f1b1e502dcdfb7bdc42))

### Features

* **passkey-auth:** export passkey service from the plugin ([aa9ab6f](https://github.com/isxwor/vendure-plugins/commit/aa9ab6fb9741af0e4f988f62637f659020243ee4))
* **passkey-auth:** publish passkey events ([17319d3](https://github.com/isxwor/vendure-plugins/commit/17319d366fdc1d2e06275e2e8fbe5f2a0a8abc3c))

### BREAKING CHANGES

* **passkey-auth:** `passkey_challenge` drops `rpId` and gains a unique index on `challenge` and a foreign key on `userId`. Generate and run a migration.
* **passkey-auth:** `PasskeyService` methods take the User's id and are renamed: `findOwn` → `findAllByUserId`, `verifyRegistration` → `register`, `rename` → `update`, `verifyAuthentication` → `authenticate`, `deleteAllForUser` → `deleteAllByUserId`. The GraphQL API is unchanged.


## [0.1.1](https://github.com/isxwor/vendure-plugins/compare/vendure-plugin-passkey-auth%400.1.0...vendure-plugin-passkey-auth%400.1.1) (2026-11-28)

### Documentation

* use block strings for GraphQL descriptions, and show the full Admin API schema in the README


## 0.1.0 (2026-11-28)

### Features

* Passkey (WebAuthn) sign-in for Administrators through a `passkey` authentication strategy
* Admin API to list, add, rename and delete the signed-in Administrator's own passkeys
* Dashboard extension: a "Sign in with a passkey" button on the login page and a Passkeys block on the profile page
