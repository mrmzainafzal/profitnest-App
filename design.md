# ProfitNest Mobile Interface Design

## Product direction

ProfitNest is a premium financial-platform client for users who need a clear, calm way to monitor balances, review administrator-configured investment plans, initiate deposits and withdrawals, and understand account activity. The interface should communicate **trust, control, and transparency** rather than promise returns. All monetary values, product terms, fees, eligibility rules, and statuses must come from the secure backend; the client must not invent or calculate authoritative financial values.

The current managed mobile foundation is an Expo/React Native project that produces an Android application and remains editable in Android Studio. It is not a native Kotlin/Jetpack Compose project, so the implementation should preserve clear boundaries and documentation for future migration if a native Kotlin client is later required.

## Screen list

| Screen | Primary content and functionality |
|---|---|
| Welcome / Login | Mobile number and password fields, forgot-password link, registration entry point, validation, loading, and friendly error states. |
| Register | Full name, mobile number, password, confirmation, terms acknowledgement, and account creation feedback. No KYC document flow. |
| Forgot Password | Mobile-number submission and neutral confirmation state that does not reveal account existence. |
| Reset Password | Reset token flow, new password, confirmation, validation, and success navigation back to login. |
| Home | Available, pending, referral, invested, and earnings summaries supplied by the API; quick actions; announcements; unread notifications; recent transactions; active-investment snapshot. |
| Plans | Server-fetched list of active plans with amount, duration, availability, and concise product-term summary. Includes refresh, loading skeleton, empty state, and error retry. |
| Plan Details | Full plan description, amount, duration, fees, product terms, risk/disclosure text, important conditions, and Invest Now action. |
| Investment Confirmation | Server-retrieved plan details, confirmation checkbox, final review, submission state, duplicate-tap protection, and backend validation result. |
| Investment Success | Confirmation reference, created investment summary, next-step links to Investments and Home. |
| Investments | Active, completed, and pending investment records with status, dates, amount, and server-provided earnings/return information. |
| Wallet | Balance summary, ledger-driven account activity, transaction filters, and links to deposit, withdrawal, and transaction details. |
| Deposit | Amount entry, available payment methods, backend-created payment order, hosted checkout handoff, pending/success/failure/cancelled states, and reference display. |
| Withdrawal | Method selection, required payout details, amount, fee, net amount, configured limits/conditions, confirmation, and status tracking. |
| Transactions | Paginated immutable ledger list with type, amount, status, date, reference, and description. |
| Transaction Details | Complete server response for one transaction, including status history and rejection/failure reason where applicable. |
| Referral | Referral code, shareable link, total referrals, referral earnings, and referral history controlled by backend rules. |
| Notifications | Read/unread notification center, unread count, announcement detail, and refresh state. |
| Profile | Full name, mobile number, referral code, account status, password change, settings, support, legal links, and logout. |
| Settings | Theme preference where supported, notification preference, support/contact entry points, and legal document links. |
| Terms & Conditions | Backend- or configuration-hosted legal terms with version/date metadata. |
| Privacy Policy | Privacy notice and data-handling information. |
| Support | Configured support contact methods and a concise help entry point without collecting unnecessary sensitive data. |

## Navigation model

The authenticated area uses five primary tabs: **Home**, **Plans**, **Wallet**, **Investments**, and **Profile**. Secondary flows are opened from these tabs using stack navigation or modal confirmation sheets. The tab bar remains focused on one-handed use, with high-contrast active states and no more than five destinations.

Unauthenticated routes are isolated from the authenticated shell. Session restoration should show a short loading state, then route to the correct shell or login screen. Expired access tokens should attempt a refresh once, then return the user to login with a clear message.

## Key user flows

### Registration and login

1. The user opens ProfitNest and chooses Create account.
2. The user enters full name, mobile number, password, and confirmation.
3. The client submits only the required fields to the API and displays validation feedback.
4. After successful registration, the user signs in or is routed according to the backend response.
5. Returning users enter mobile number and password; secure session tokens are stored in the platform keystore, not plain local storage.

### Reviewing and selecting a plan

1. The user opens Plans.
2. The client requests active plans from the backend and renders server-provided amounts and terms.
3. The user taps a plan to open Plan Details.
4. The user reviews fees, duration, product terms, and disclosures.
5. The user taps Invest Now and reviews a confirmation screen populated from the selected plan ID.
6. The backend validates account status, plan availability, amount, balance, eligibility, duplicate requests, and transaction state.
7. The client displays the authoritative success or error response and never locally credits a balance.

### Deposit

1. The user opens Deposit from Home or Wallet.
2. The user enters an amount and selects an available payment method.
3. The client asks the backend to create a payment order.
4. The user completes the provider-hosted checkout or follows the configured manual-payment instructions.
5. The backend verifies the provider callback/webhook and credits the wallet only after verified success.
6. The app refreshes wallet and deposit status, showing pending when confirmation is not yet available.

### Withdrawal

1. The user opens Withdraw and selects a configured payment method.
2. The app shows available balance, configured limits, fee, and estimated net amount from the backend.
3. The user enters only the required payout details.
4. The user reviews and confirms the request.
5. The backend validates account status, balance, limits, duplicate requests, method, and required details.
6. The app shows the resulting status and reference without modifying balances locally.

### Referral and notifications

1. The user opens Referral to view the server-generated code and link.
2. The user shares the link using the device share sheet when available.
3. Referral totals and earnings are refreshed from the backend.
4. Notification events update the in-app count and list; push delivery can be connected later through the backend notification service.

## Visual system

The brand uses a deep **midnight navy** foundation (`#0B1220`), a rich **profit green** accent (`#19B36B`), and a restrained **gold highlight** (`#E6B75A`) for verified or premium emphasis. Surfaces use `#121D2D` in dark mode and `#FFFFFF` / `#F5F8FC` in light mode. Primary text is `#F4F7FB` in dark mode and `#132033` in light mode; secondary text is `#91A0B5` and `#5E6D80` respectively. Errors use `#E86A6A`, warnings use `#D9A441`, and positive states use the brand green.

Cards use 16–20 px corner radii, 16–20 px internal padding, and restrained borders instead of heavy shadows. The primary action is a full-width green button with clear pressed and disabled states. Amounts are visually prominent but never presented as guaranteed returns. Status chips use text plus color so that meaning is not conveyed by color alone.

Typography should use a highly legible system sans-serif hierarchy: 28–32 px display balance, 20–24 px section heading, 16–18 px card title, and 13–15 px supporting metadata. Numeric values should use tabular alignment where possible. All important actions should be reachable near the lower half of the screen for one-handed use.

## Accessibility and states

Every network-backed screen requires loading, success, empty, and recoverable error states. Lists should be paginated and use efficient native list primitives. Touch targets should be at least 44 px, form fields must have labels and validation text, and status information must not rely on color alone. Sensitive values should support deliberate concealment where appropriate. The app should request only notification permission when the notification feature is enabled.

## Data boundaries

The mobile client sends identifiers and user-entered inputs, such as a selected plan ID or requested withdrawal amount. The backend remains authoritative for balances, plan terms, fees, eligibility, returns, transaction status, payment verification, referral rules, permissions, and ledger entries. No MySQL credentials, payment secrets, signing keys, or business-critical return calculations belong in the mobile bundle.
