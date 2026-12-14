CREATE TABLE `trip_cities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tripId` int NOT NULL,
	`nameKey` varchar(120) NOT NULL,
	`address` varchar(255),
	`lat` double,
	`lng` double,
	`placeId` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `trip_cities_id` PRIMARY KEY(`id`),
	CONSTRAINT `unique_trip_city` UNIQUE(`tripId`,`nameKey`)
);
--> statement-breakpoint
ALTER TABLE `trip_cities` ADD CONSTRAINT `trip_cities_tripId_trips_id_fk` FOREIGN KEY (`tripId`) REFERENCES `trips`(`id`) ON DELETE cascade ON UPDATE no action;