ALTER TABLE `paymentMethods` ADD `iban` varchar(34);--> statement-breakpoint
ALTER TABLE `withdrawals` ADD `rejectionReason` text;--> statement-breakpoint
ALTER TABLE `withdrawals` ADD `rejectedAt` timestamp;--> statement-breakpoint
ALTER TABLE `withdrawals` ADD `updatedAt` timestamp DEFAULT (now()) NOT NULL ON UPDATE CURRENT_TIMESTAMP;--> statement-breakpoint
CREATE INDEX `deposits_status_idx` ON `deposits` (`status`);--> statement-breakpoint
CREATE INDEX `deposits_tx_dup_idx` ON `deposits` (`paymentMethodId`,`transactionId`);--> statement-breakpoint
CREATE INDEX `investments_status_idx` ON `investments` (`status`);--> statement-breakpoint
CREATE INDEX `notifications_user_read_idx` ON `notifications` (`userId`,`isRead`);--> statement-breakpoint
CREATE INDEX `walletTransactions_user_created_idx` ON `walletTransactions` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `withdrawals_status_idx` ON `withdrawals` (`status`);