import { ApiProperty } from '@nestjs/swagger';

/** Documentation Swagger — validation via `agencyOnboardingSchema` / `organisationDecisionSchema` (Zod). */

class OrgDocumentInputDto {
  @ApiProperty({ enum: ['RCCM', 'AGREMENT', 'CARTE_PRO', 'ATTESTATION_FISCALE', 'MANDAT_GESTION'] })
  type!: string;

  @ApiProperty({ description: 'Clé renvoyée par POST /uploads/sign (préfixe organisations/...)' })
  storageKey!: string;
}

export class AgencyOnboardingDto {
  @ApiProperty({ example: 'Immo Plateau SARL' })
  raisonSociale!: string;

  @ApiProperty({ example: 'CI-ABJ-2021-B-12345' })
  rccm!: string;

  @ApiProperty({ example: 'AGR-2022-0456' })
  numeroAgrement!: string;

  @ApiProperty({ example: 'CP-2022-0456' })
  carteProfessionnelle!: string;

  @ApiProperty({ type: [OrgDocumentInputDto] })
  documents!: OrgDocumentInputDto[];
}

export class OrganisationDecisionDto {
  @ApiProperty({ enum: ['AGREEE', 'REJETEE'] })
  decision!: string;

  @ApiProperty({ required: false, description: 'Obligatoire si REJETEE' })
  motif?: string;
}
