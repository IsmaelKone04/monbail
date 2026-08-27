import { ApiPropertyOptional } from '@nestjs/swagger';

/** Documentation Swagger — validation via `updateProfileSchema` (Zod). */
export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Awa Traoré Koné' })
  fullName?: string;

  @ApiPropertyOptional({ example: 'awa@example.ci', nullable: true })
  email?: string | null;
}
