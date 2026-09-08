import { ApiProperty } from '@nestjs/swagger';

/** Schémas Swagger — la validation effective passe par Zod (`@monbail/domain`). */

export class ForgotPasswordDto {
  @ApiProperty({ example: '+2250101020304', description: 'Numéro de téléphone du compte' })
  identifiant!: string;

  @ApiProperty({ enum: ['SMS', 'EMAIL'], default: 'SMS', required: false })
  canal?: string;
}

export class VerifyResetOtpDto {
  @ApiProperty({ example: '+2250101020304' })
  identifiant!: string;

  @ApiProperty({ example: '123456', description: 'Code à 6 chiffres reçu par SMS' })
  code!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Jeton reçu par e-mail ou délivré après vérification de l’OTP' })
  resetToken!: string;

  @ApiProperty({ minLength: 8, description: 'Nouveau mot de passe' })
  password!: string;
}
