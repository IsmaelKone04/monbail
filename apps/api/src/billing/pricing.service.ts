import { Injectable } from '@nestjs/common';
import type { PricingConfig } from '@prisma/client';
import {
  BOOST_DUREE_JOURS,
  BOOST_OFFER_LABEL,
  BoostOffer,
  type Tarifs,
  type UpdatePricingInput,
} from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';
import { PrismaService } from '../prisma/prisma.service.js';

const SINGLETON = 'singleton';

/**
 * Barème unique de la plateforme. Une ligne `PricingConfig` (créée à la volée à
 * partir des valeurs d'environnement), éditable par un admin — permet d'ajuster
 * les tarifs sans redéploiement.
 */
@Injectable()
export class PricingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  /** Renvoie la config, en la créant depuis l'environnement si elle n'existe pas. */
  async current(): Promise<PricingConfig> {
    const existing = await this.prisma.pricingConfig.findUnique({ where: { id: SINGLETON } });
    if (existing) return existing;
    return this.prisma.pricingConfig.create({
      data: {
        id: SINGLETON,
        escrowCommissionRate: this.config.get('ESCROW_COMMISSION_RATE'),
        escrowServiceFee: this.config.get('ESCROW_SERVICE_FEE'),
        saleCommissionRate: this.config.get('SALE_ESCROW_COMMISSION_RATE'),
        saleServiceFee: this.config.get('SALE_SERVICE_FEE'),
        boostRemontee7jPrice: this.config.get('BOOST_REMONTEE_7J_PRICE'),
        boostMiseEnAvant14jPrice: this.config.get('BOOST_MISE_EN_AVANT_14J_PRICE'),
        boostUrgent30jPrice: this.config.get('BOOST_URGENT_30J_PRICE'),
        salePackPrice: this.config.get('SALE_PACK_PRICE'),
        tvaRate: this.config.get('TVA_RATE'),
      },
    });
  }

  async update(adminId: string, input: UpdatePricingInput): Promise<PricingConfig> {
    await this.current();
    return this.prisma.pricingConfig.update({
      where: { id: SINGLETON },
      data: { ...input, updatedById: adminId },
    });
  }

  /** Prix d'un boost pour une offre donnée. */
  async boostPrice(offer: BoostOffer): Promise<number> {
    const p = await this.current();
    switch (offer) {
      case BoostOffer.REMONTEE_7J:
        return p.boostRemontee7jPrice;
      case BoostOffer.MISE_EN_AVANT_14J:
        return p.boostMiseEnAvant14jPrice;
      case BoostOffer.URGENT_30J:
        return p.boostUrgent30jPrice;
    }
  }

  async salePackPrice(): Promise<number> {
    return (await this.current()).salePackPrice;
  }

  async tvaRate(): Promise<number> {
    return (await this.current()).tvaRate;
  }

  /** Vue publique du barème (`GET /tarifs`). */
  async tarifs(): Promise<Tarifs> {
    const p = await this.current();
    const prix: Record<BoostOffer, number> = {
      REMONTEE_7J: p.boostRemontee7jPrice,
      MISE_EN_AVANT_14J: p.boostMiseEnAvant14jPrice,
      URGENT_30J: p.boostUrgent30jPrice,
    };
    return {
      escrowCommissionRate: p.escrowCommissionRate,
      escrowServiceFee: p.escrowServiceFee,
      saleCommissionRate: p.saleCommissionRate,
      saleServiceFee: p.saleServiceFee,
      boost: Object.fromEntries(
        (Object.keys(prix) as BoostOffer[]).map((offer) => [
          offer,
          {
            montant: prix[offer],
            dureeJours: BOOST_DUREE_JOURS[offer],
            libelle: BOOST_OFFER_LABEL[offer],
          },
        ]),
      ) as Tarifs['boost'],
      salePackPrice: p.salePackPrice,
      tvaRate: p.tvaRate,
      devise: 'XOF',
    };
  }
}
