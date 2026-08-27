/* eslint-disable no-console */
import { PrismaClient, type Prisma } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

const MDP_DEMO = 'monbail123';

async function hash(pw: string): Promise<string> {
  return argon2.hash(pw, { type: argon2.argon2id });
}

async function main(): Promise<void> {
  const passwordHash = await hash(MDP_DEMO);

  const admin = await prisma.user.upsert({
    where: { phone: '+2250700000000' },
    update: {},
    create: {
      phone: '+2250700000000',
      passwordHash,
      fullName: 'Admin monbail',
      email: 'admin@monbail.ci',
      role: 'ADMIN',
      kycStatus: 'VERIFIE',
    },
  });

  const proprietaire = await prisma.user.upsert({
    where: { phone: '+2250101010101' },
    update: {},
    create: {
      phone: '+2250101010101',
      passwordHash,
      fullName: 'Konan Yao',
      role: 'PROPRIETAIRE',
      kycStatus: 'VERIFIE',
      monbailScore: 82,
      scoreUpdatedAt: new Date(),
    },
  });

  const locataire = await prisma.user.upsert({
    where: { phone: '+2250202020202' },
    update: {},
    create: {
      phone: '+2250202020202',
      passwordHash,
      fullName: 'Aïcha Traoré',
      role: 'LOCATAIRE',
      kycStatus: 'VERIFIE',
      monbailScore: 74,
      scoreUpdatedAt: new Date(),
    },
  });

  await prisma.mobileMoneyAccount.upsert({
    where: { operator_phone: { operator: 'WAVE', phone: '+2250101010101' } },
    update: {},
    create: {
      userId: proprietaire.id,
      operator: 'WAVE',
      phone: '+2250101010101',
      accountName: 'KONAN YAO',
      verifiedAt: new Date(),
    },
  });

  const annonces: Prisma.ListingCreateInput[] = [
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Studio meublé à Cocody Angré',
      description: 'Studio propre, eau et électricité individuelles, proche du carrefour Duncan.',
      transactionType: 'LOCATION',
      propertyType: 'STUDIO',
      category: 'HABITATION',
      commune: 'COCODY',
      quartier: 'Angré 8e Tranche',
      adresseDeclaree: 'Îlot 42, lot 7, après la pharmacie Saint-Jean',
      reperes: 'Après la pharmacie Saint-Jean, immeuble bleu à droite',
      latitude: 5.397,
      longitude: -3.983,
      surfaceM2: 24,
      nombrePieces: 1,
      meuble: true,
      loyerMensuel: 120_000,
      avanceDemandee: 240_000,
      cautionDemandee: 240_000,
      compteurCie: 'CIECOCODY000123',
      compteurSodeci: 'SODECICOCODY55021',
      status: 'PUBLIEE',
      verificationLevel: 'PROPRIETE_VERIFIEE_SUR_PLACE',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Deux pièces à Yopougon Selmer',
      description: 'Appartement 2 pièces, cour commune calme, forage disponible.',
      transactionType: 'LOCATION',
      propertyType: 'DEUX_PIECES',
      category: 'HABITATION',
      commune: 'YOPOUGON',
      quartier: 'Selmer',
      adresseDeclaree: 'Rue du marché Selmer 2, cour verte',
      reperes: 'Non loin de l’école EPP Selmer 2',
      latitude: 5.345,
      longitude: -4.09,
      surfaceM2: 40,
      nombrePieces: 2,
      meuble: false,
      loyerMensuel: 75_000,
      avanceDemandee: 150_000,
      cautionDemandee: 150_000,
      compteurCie: 'CIEYOP004567',
      status: 'PUBLIEE',
      verificationLevel: 'DOCUMENTS_VERIFIES',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Trois pièces à Marcory Résidentiel',
      description: 'Trois pièces spacieuses, quartier résidentiel sécurisé, parking.',
      transactionType: 'LOCATION',
      propertyType: 'TROIS_PIECES',
      category: 'HABITATION',
      commune: 'MARCORY',
      quartier: 'Résidentiel',
      adresseDeclaree: 'Boulevard du Cameroun, résidence Les Palmiers, appt 3',
      latitude: 5.3,
      longitude: -3.983,
      surfaceM2: 65,
      nombrePieces: 3,
      meuble: false,
      loyerMensuel: 180_000,
      avanceDemandee: 360_000,
      cautionDemandee: 360_000,
      compteurCie: 'CIEMAR007890',
      status: 'PUBLIEE',
      verificationLevel: 'DOCUMENTS_VERIFIES',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Villa basse à Port-Bouët Gonzagueville (quartier non desservi)',
      description:
        'Villa 4 pièces neuve dans un quartier en extension. Pas encore de branchement SODECI ni CIE : eau par forage, électricité par groupe/solaire. Prix ajusté en conséquence.',
      transactionType: 'LOCATION',
      propertyType: 'VILLA_BASSE',
      category: 'HABITATION',
      commune: 'PORT_BOUET',
      quartier: 'Gonzagueville extension',
      adresseDeclaree: 'Nouveau lotissement derrière la station, lot B-118',
      reperes: 'À 300 m après le château d’eau en construction',
      latitude: 5.256,
      longitude: -3.9,
      surfaceM2: 90,
      nombrePieces: 4,
      meuble: false,
      loyerMensuel: 90_000,
      avanceDemandee: 180_000,
      cautionDemandee: 90_000,
      referenceFonciere: 'LOTB118GONZAG',
      zoneNonDesservie: true,
      status: 'PUBLIEE',
      verificationLevel: 'NON_VERIFIE',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Chambre en cour commune à Abobo Avocatier',
      description:
        'Chambre indépendante dans une cour commune calme, douche et cuisine partagées, eau et courant compris dans le loyer.',
      transactionType: 'LOCATION',
      propertyType: 'COUR_COMMUNE',
      category: 'HABITATION',
      commune: 'ABOBO',
      quartier: 'Avocatier',
      adresseDeclaree: 'Rue derrière le marché Avocatier, cour de M. Koffi',
      latitude: 5.42,
      longitude: -4.02,
      surfaceM2: 12,
      nombrePieces: 1,
      meuble: false,
      loyerMensuel: 25_000,
      avanceDemandee: 50_000,
      cautionDemandee: 25_000,
      compteurCie: 'CIEABOBO091234',
      status: 'PUBLIEE',
      verificationLevel: 'DOCUMENTS_VERIFIES',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Villa 5 pièces à vendre à Cocody Riviera 4',
      description:
        'Villa individuelle sur 400 m², 5 pièces, séjour double, garage 2 voitures, titre foncier disponible. Quartier résidentiel calme et sécurisé.',
      transactionType: 'VENTE',
      propertyType: 'VILLA_BASSE',
      category: 'HABITATION',
      commune: 'COCODY',
      quartier: 'Riviera 4',
      adresseDeclaree: 'Rue L112, Riviera 4, îlot 22 lot 8',
      latitude: 5.36,
      longitude: -3.96,
      surfaceM2: 260,
      nombrePieces: 5,
      meuble: false,
      prixVente: 185_000_000,
      referenceFonciere: 'TF12345COCODYRIV4',
      compteurCie: 'CIECOCODYRIV088877',
      status: 'PUBLIEE',
      verificationLevel: 'DOCUMENTS_VERIFIES',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Terrain nu 500 m² à vendre à Bingerville Akandjé',
      description:
        'Parcelle viabilisée de 500 m² dans un lotissement approuvé, accès bitumé, lettre d’attribution et ACD en cours. Idéale construction habitation.',
      transactionType: 'VENTE',
      propertyType: 'TERRAIN_NU',
      category: 'TERRAIN',
      commune: 'BINGERVILLE',
      quartier: 'Akandjé',
      adresseDeclaree: 'Lotissement SICOGI extension, îlot 7 lot 12',
      latitude: 5.35,
      longitude: -3.88,
      surfaceM2: 500,
      prixVente: 25_000_000,
      referenceFonciere: 'LOT12ILOT7SICOGIBING',
      zoneNonDesservie: true,
      status: 'PUBLIEE',
      verificationLevel: 'NON_VERIFIE',
      publishedAt: new Date(),
    },
    {
      owner: { connect: { id: proprietaire.id } },
      titre: 'Magasin 30 m² en location à Adjamé Roxy',
      description:
        'Local commercial sur rue passante, rideau métallique, arrière-boutique, eau et électricité. Bail commercial, montants négociés directement.',
      transactionType: 'LOCATION',
      propertyType: 'MAGASIN',
      category: 'COMMERCE',
      commune: 'ADJAME',
      quartier: 'Roxy',
      adresseDeclaree: 'Avenue 13, immeuble en face de l’entrée du marché Roxy',
      latitude: 5.36,
      longitude: -4.02,
      surfaceM2: 30,
      meuble: false,
      loyerMensuel: 200_000,
      avanceDemandee: 1_200_000,
      cautionDemandee: 600_000,
      compteurCie: 'CIEADJAMEROXY045566',
      status: 'PUBLIEE',
      verificationLevel: 'DOCUMENTS_VERIFIES',
      publishedAt: new Date(),
    },
  ];

  await prisma.barometreAgregat.deleteMany({});
  await prisma.marketSample.deleteMany({});
  await prisma.listing.deleteMany({ where: { ownerId: proprietaire.id } });
  for (const data of annonces) {
    const listing = await prisma.listing.create({ data });
    const montant = data.loyerMensuel ?? data.prixVente ?? null;
    if (montant != null) {
      await prisma.marketSample.create({
        data: {
          transactionType: data.transactionType ?? 'LOCATION',
          commune: data.commune,
          quartier: data.quartier,
          propertyType: data.propertyType,
          category: data.category ?? 'HABITATION',
          surfaceM2: data.surfaceM2,
          montant,
          prixM2: Math.round((montant / data.surfaceM2) * 100) / 100,
          source: 'ANNONCE_PUBLIEE',
          listingId: listing.id,
        },
      });
    }
  }

  // ── Historique de marché synthétique pour alimenter le baromètre en démo ────
  // En production ces lignes viennent des annonces publiées et des baux conclus ;
  // ici on injecte un échantillon représentatif pour que le baromètre ait du sens
  // dès le premier lancement. Générateur déterministe (pas de hasard non semé).
  type Repere = {
    transactionType: 'LOCATION' | 'VENTE';
    commune: string;
    category: 'HABITATION' | 'TERRAIN' | 'COMMERCE';
    propertyType: string;
    surface: number;
    prixM2Ref: number;
    n: number;
  };
  const reperes: Repere[] = [
    { transactionType: 'LOCATION', commune: 'COCODY', category: 'HABITATION', propertyType: 'STUDIO', surface: 25, prixM2Ref: 5200, n: 9 },
    { transactionType: 'LOCATION', commune: 'COCODY', category: 'HABITATION', propertyType: 'TROIS_PIECES', surface: 80, prixM2Ref: 3400, n: 8 },
    { transactionType: 'LOCATION', commune: 'YOPOUGON', category: 'HABITATION', propertyType: 'DEUX_PIECES', surface: 42, prixM2Ref: 1900, n: 10 },
    { transactionType: 'LOCATION', commune: 'YOPOUGON', category: 'HABITATION', propertyType: 'COUR_COMMUNE', surface: 12, prixM2Ref: 2100, n: 7 },
    { transactionType: 'LOCATION', commune: 'MARCORY', category: 'HABITATION', propertyType: 'TROIS_PIECES', surface: 70, prixM2Ref: 2900, n: 6 },
    { transactionType: 'LOCATION', commune: 'ABOBO', category: 'HABITATION', propertyType: 'DEUX_PIECES', surface: 38, prixM2Ref: 1500, n: 8 },
    { transactionType: 'LOCATION', commune: 'ADJAME', category: 'COMMERCE', propertyType: 'MAGASIN', surface: 28, prixM2Ref: 7000, n: 7 },
    { transactionType: 'LOCATION', commune: 'TREICHVILLE', category: 'COMMERCE', propertyType: 'MAGASIN', surface: 32, prixM2Ref: 6200, n: 6 },
    { transactionType: 'VENTE', commune: 'COCODY', category: 'HABITATION', propertyType: 'VILLA_BASSE', surface: 250, prixM2Ref: 700_000, n: 6 },
    { transactionType: 'VENTE', commune: 'BINGERVILLE', category: 'TERRAIN', propertyType: 'TERRAIN_NU', surface: 500, prixM2Ref: 52_000, n: 9 },
    { transactionType: 'VENTE', commune: 'SONGON', category: 'TERRAIN', propertyType: 'TERRAIN_NU', surface: 600, prixM2Ref: 28_000, n: 8 },
    { transactionType: 'VENTE', commune: 'PORT_BOUET', category: 'HABITATION', propertyType: 'MAISON', surface: 160, prixM2Ref: 320_000, n: 6 },
  ];
  const samples: Prisma.MarketSampleCreateManyInput[] = [];
  const now = Date.now();
  for (const r of reperes) {
    for (let i = 0; i < r.n; i += 1) {
      // Variation déterministe ±18 % autour de la référence (suites coprimes).
      const facteur = 1 + (((i * 7 + 3) % 19) / 19 - 0.5) * 0.36;
      const surface = Math.round(r.surface * (0.85 + (((i * 11 + 5) % 17) / 17) * 0.3));
      const prixM2 = Math.round(r.prixM2Ref * facteur);
      const montant =
        r.transactionType === 'LOCATION'
          ? Math.round((prixM2 * surface) / 1000) * 1000
          : Math.round((prixM2 * surface) / 100_000) * 100_000;
      samples.push({
        transactionType: r.transactionType,
        commune: r.commune as Prisma.MarketSampleCreateManyInput['commune'],
        quartier: null,
        propertyType: r.propertyType as Prisma.MarketSampleCreateManyInput['propertyType'],
        category: r.category as Prisma.MarketSampleCreateManyInput['category'],
        surfaceM2: surface,
        montant,
        prixM2: Math.round((montant / surface) * 100) / 100,
        source: r.transactionType === 'LOCATION' ? 'BAIL_CONCLU' : 'VENTE_CONCLUE',
        sampledAt: new Date(now - i * 86_400_000 * 3),
      });
    }
  }
  await prisma.marketSample.createMany({ data: samples });

  // Recherches sauvegardées de démonstration (locataire) + notification d'accueil.
  await prisma.savedSearch.deleteMany({ where: { userId: locataire.id } });
  await prisma.savedSearch.createMany({
    data: [
      {
        userId: locataire.id,
        label: 'Studio meublé à Cocody < 130 000',
        criteria: { commune: 'COCODY', type: 'STUDIO', meuble: true, budget: 120_000 },
        alertEnabled: true,
      },
      {
        userId: locataire.id,
        label: '2 pièces Yopougon',
        criteria: { commune: 'YOPOUGON', type: 'DEUX_PIECES', budget: 80_000 },
        alertEnabled: false,
      },
      {
        userId: locataire.id,
        label: 'Terrain à acheter à Bingerville < 30 M',
        criteria: {
          transactionType: 'VENTE',
          categorie: 'TERRAIN',
          commune: 'BINGERVILLE',
          prixMax: 30_000_000,
        },
        alertEnabled: true,
      },
    ],
  });

  await prisma.notification.deleteMany({
    where: { userId: locataire.id, template: 'BIENVENUE' },
  });
  await prisma.notification.create({
    data: {
      userId: locataire.id,
      channel: 'IN_APP',
      template: 'BIENVENUE',
      payload: { motif: 'Bienvenue sur monbail. Sauvegardez une recherche pour être alerté.' },
    },
  });

  console.log('Seed terminé :');
  console.table([
    { role: 'ADMIN', phone: admin.phone, mdp: MDP_DEMO },
    { role: 'PROPRIETAIRE', phone: proprietaire.phone, mdp: MDP_DEMO },
    { role: 'LOCATAIRE', phone: locataire.phone, mdp: MDP_DEMO },
  ]);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
