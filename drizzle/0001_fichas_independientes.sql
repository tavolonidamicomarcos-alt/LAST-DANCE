CREATE TABLE `cambios` (
	`id` text PRIMARY KEY NOT NULL,
	`valido` integer NOT NULL,
	`creado` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `fichas` (
	`tipo` text NOT NULL,
	`id` text NOT NULL,
	`version` integer NOT NULL,
	`borrada` integer DEFAULT 0 NOT NULL,
	`dato` text NOT NULL,
	`actualizada` integer NOT NULL,
	PRIMARY KEY(`tipo`, `id`)
);
