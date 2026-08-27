import { ApiProperty } from '@nestjs/swagger';

/** Documentation Swagger — validation via `kycSubmitSchema` / `kycDecisionSchema` (Zod). */

class KycDocumentInputDto {
  @ApiProperty({
    enum: [
      'CNI_RECTO',
      'CNI_VERSO',
      'PASSEPORT',
      'SELFIE',
      'TITRE_PROPRIETE',
      'ATTESTATION_VILLAGEOISE',
    ],
  })
  type!: string;

  @ApiProperty({ description: 'Clé renvoyée par POST /uploads/sign (préfixe kyc/...)' })
  storageKey!: string;
}

class MobileMoneyClaimDto {
  @ApiProperty({ enum: ['ORANGE', 'MTN', 'MOOV', 'WAVE'] })
  operator!: string;

  @ApiProperty({ example: '+2250101020304' })
  phone!: string;

  @ApiProperty({ example: 'AWA TRAORE', description: 'Nom nominatif du compte' })
  accountName!: string;
}

export class KycSubmitDto {
  @ApiProperty({ type: [KycDocumentInputDto] })
  documents!: KycDocumentInputDto[];

  @ApiProperty({ type: MobileMoneyClaimDto })
  mobileMoney!: MobileMoneyClaimDto;
}

export class KycDecisionDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ enum: ['VERIFIE', 'REJETE'] })
  decision!: string;

  @ApiProperty({ required: false, description: 'Obligatoire si REJETE' })
  motif?: string;
}
