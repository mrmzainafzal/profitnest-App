ALTER TABLE `deposits` ADD `transactionId` varchar(100);--> statement-breakpoint
ALTER TABLE `deposits` ADD `senderName` varchar(200);--> statement-breakpoint
ALTER TABLE `deposits` ADD `senderAccountNumber` varchar(100);--> statement-breakpoint
ALTER TABLE `deposits` ADD `proofUrl` varchar(500);--> statement-breakpoint
ALTER TABLE `deposits` ADD `proofKey` varchar(500);--> statement-breakpoint
ALTER TABLE `deposits` ADD `rejectionReason` text;--> statement-breakpoint
ALTER TABLE `deposits` ADD `rejectedAt` timestamp;--> statement-breakpoint
ALTER TABLE `deposits` ADD `updatedAt` timestamp DEFAULT (now()) NOT NULL ON UPDATE CURRENT_TIMESTAMP;--> statement-breakpoint
ALTER TABLE `paymentMethods` ADD `accountTitle` varchar(200);--> statement-breakpoint
ALTER TABLE `paymentMethods` ADD `accountNumber` varchar(100);--> statement-breakpoint
ALTER TABLE `paymentMethods` ADD `instructions` text;