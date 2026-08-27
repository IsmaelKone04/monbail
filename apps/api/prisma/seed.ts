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
      propertyType: 'STUDIO',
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
      propertyType: 'DEUX_PIECES',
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
      propertyType: 'TROIS_PIECES',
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
      propertyType: 'VILLA_BASSE',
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
  ];

  await prisma.listing.deleteMany({ where: { ownerId: proprietaire.id } });
  for (const data of annonces) {
    const listing = await prisma.listing.create({ data });
    await prisma.rentSample.create({
      data: {
        commune: data.commune,
        quartier: data.quartier,
        propertyType: data.propertyType,
        surfaceM2: data.surfaceM2,
        loyerMensuel: data.loyerMensuel,
        prixM2: Math.round((data.loyerMensuel / data.surfaceM2) * 100) / 100,
        source: 'ANNONCE_PUBLIEE',
        listingId: listing.id,
      },
    });
  }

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
