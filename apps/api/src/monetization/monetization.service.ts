import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { BoostService } from './boost.service.js';
import { SalePackService } from './sale-pack.service.js';

/**
 * Point d'entrée unique appelé par le webhook de paiement pour les encaissements
 * de monétisation (boost, pack). Route vers le service concerné selon le
 * `purpose` du paiement.
 */
@Injectable()
export class MonetizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly boost: BoostService,
    private readonly salePack: SalePackService,
  ) {}

  async onPaid(paymentId: string, echec: boolean): Promise<void> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: { purpose: true },
    });
    if (payment?.purpose === 'BOOST_ANNONCE') return this.boost.onPaid(paymentId, echec);
    if (payment?.purpose === 'PACK_VENTE_SECURISEE') return this.salePack.onPaid(paymentId, echec);
  }
}
