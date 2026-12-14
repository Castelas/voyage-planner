CREATE TABLE `flights` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tripId` int NOT NULL,
	`direction` enum('arrival','departure') NOT NULL,
	`position` int NOT NULL DEFAULT 0,
	`flightNumber` varchar(20),
	`airline` varchar(80),
	`fromAirport` varchar(80),
	`toAirport` varchar(80),
	`departureDate` varchar(10),
	`departureTime` varchar(5),
	`arrivalDate` varchar(10),
	`arrivalTime` varchar(5),
	`bookingCode` varchar(20),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `flights_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `flights` ADD CONSTRAINT `flights_tripId_trips_id_fk` FOREIGN KEY (`tripId`) REFERENCES `trips`(`id`) ON DELETE cascade ON UPDATE no action;