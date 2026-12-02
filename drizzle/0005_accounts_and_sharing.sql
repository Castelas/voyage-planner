CREATE TABLE `trip_invites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tripId` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`invitedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `trip_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `unique_invite` UNIQUE(`tripId`,`email`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `passwordHash` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE(`email`);--> statement-breakpoint
ALTER TABLE `trip_invites` ADD CONSTRAINT `trip_invites_tripId_trips_id_fk` FOREIGN KEY (`tripId`) REFERENCES `trips`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `trip_invites` ADD CONSTRAINT `trip_invites_invitedBy_users_id_fk` FOREIGN KEY (`invitedBy`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;