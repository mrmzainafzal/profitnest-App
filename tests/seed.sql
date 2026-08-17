-- ProfitNest local integration seed.
-- Run AFTER `drizzle-kit migrate` and BEFORE tests/integration.e2e.ts + tests/http.smoke.ts.
INSERT INTO `roles` (name, description) VALUES ('user','Standard account'), ('admin','Administrator account');
INSERT INTO `paymentMethods` (name, type, accountTitle, accountNumber, accountDetails, instructions, isActive) VALUES
 ('Bank Transfer','bank','ProfitNest Ops','1234-5678-90','Send to account 1234-5678-90 (Bank Ltd). Use your name as reference.','Transfer the exact amount to the account above, then save the bank transaction/reference ID and upload your payment screenshot.',1),
 ('JazzCash','wallet','ProfitNest','03001234567','Send to 0300-1234567 (JazzCash wallet).','Send the amount to the JazzCash number above, save the transaction ID, then upload your payment screenshot.',1),
 ('EasyPaisa','wallet','ProfitNest','03007654321','Send to 0300-7654321 (EasyPaisa wallet).','Send the amount to the EasyPaisa number above, save the transaction ID, then upload your payment screenshot.',1),
 ('USDT (TRC20)','crypto','','TRxE2E1exampleAddressPlaceholder','Send USDT to TRxE2E1exampleAddressPlaceholder. Send only USDT/TRC20.','Send only USDT/TRC20 to the address above, save the TxID, then upload your payment screenshot.',1);
INSERT INTO `investmentPlans` (name, description, minAmount, maxAmount, dailyRate, durationDays, isActive) VALUES
 ('Starter','A short, low-entry plan for first-time investors.','100.00','1000.00','1.0000',30,1),
 ('Growth','A balanced medium-term plan with higher daily returns.','1000.00','10000.00','1.5000',60,1),
 ('Wealth','A long-term plan for larger capital.','10000.00','0.00','2.0000',90,1);
INSERT INTO `users` (openId, name, email, loginMethod, role) VALUES
 ('e2e-user','E2E User','e2e.user@example.com','password','user'),
 ('e2e-admin','E2E Admin','e2e.admin@example.com','password','admin'),
 ('e2e-user-2','E2E User Two','e2e.user2@example.com','password','user');