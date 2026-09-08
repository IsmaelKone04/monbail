import { ApiProperty } from '@nestjs/swagger';

/** Schéma Swagger — la validation effective passe par Zod (`@monbail/domain`). */
export class GeoResolveDto {
  @ApiProperty({
    example: 'https://maps.app.goo.gl/xY7z9',
    description: 'Lien Google Maps partagé, ou coordonnées « lat, lng » collées',
  })
  url!: string;
}
