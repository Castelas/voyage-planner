ALTER TABLE `flights` ADD `airportName` varchar(160);--> statement-breakpoint
ALTER TABLE `flights` ADD `airportAddress` varchar(255);--> statement-breakpoint
ALTER TABLE `flights` ADD `airportLat` double;--> statement-breakpoint
ALTER TABLE `flights` ADD `airportLng` double;--> statement-breakpoint
ALTER TABLE `flights` ADD `airportPlaceId` varchar(255);