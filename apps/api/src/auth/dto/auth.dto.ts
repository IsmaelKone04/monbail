import { ApiProperty } from '@nestjs/swagger';

/** Schémas Swagger — la validation effective passe par Zod (`@monbail/domain`). */

export class RegisterDto {
  @ApiProperty({ example: '+2250101020304', description: 'Numéro ivoirien (10 chiffres)' })
  phone!: string;

  @ApiProperty({ example: 'motdepasse8', minLength: 8 })
  password!: string;

  @ApiProperty({ example: 'Awa Traoré' })
  fullName!: string;

  @ApiProperty({ required: false, example: 'awa@example.ci' })
  email?: string;

  @ApiProperty({ enum: ['LOCATAIRE', 'PROPRIETAIRE'] })
  role!: string;

  @ApiProperty({ example: true, description: 'Acceptation des CGU (obligatoire)' })
  acceptCGU!: boolean;
}

export class LoginDto {
  @ApiProperty({ example: '+2250101020304' })
  phone!: string;

  @ApiProperty({ example: 'motdepasse8' })
  password!: string;
}

export class RefreshDto {
  @ApiProperty({ description: 'Jeton de rafraîchissement obtenu à la connexion' })
  refreshToken!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  currentPassword!: string;

  @ApiProperty({ minLength: 8 })
  newPassword!: string;
}
