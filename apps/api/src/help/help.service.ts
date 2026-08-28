import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  HelpArticle,
  HelpArticleCategory,
  HelpArticleListItem,
  HelpArticleUpsertInput,
} from '@monbail/domain';
import { PrismaService } from '../prisma/prisma.service.js';

type Row = {
  id: string;
  slug: string;
  titre: string;
  categorie: HelpArticleCategory;
  resume: string;
  corps: string;
  ordre: number;
  publie: boolean;
  updatedAt: Date;
};

@Injectable()
export class HelpService {
  constructor(private readonly prisma: PrismaService) {}

  /** Liste publique, articles publiés uniquement, groupables par catégorie côté web. */
  async listPublic(): Promise<HelpArticleListItem[]> {
    const rows = await this.prisma.helpArticle.findMany({
      where: { publie: true },
      orderBy: [{ categorie: 'asc' }, { ordre: 'asc' }, { titre: 'asc' }],
    });
    return rows.map((r) => this.toListItem(r));
  }

  async getPublic(slug: string): Promise<HelpArticle> {
    const row = await this.prisma.helpArticle.findUnique({ where: { slug } });
    if (!row || !row.publie) throw new NotFoundException('Article introuvable');
    await this.prisma.helpArticle
      .update({ where: { id: row.id }, data: { vues: { increment: 1 } } })
      .catch(() => undefined);
    return this.toArticle(row);
  }

  // ── Admin ────────────────────────────────────────────────────────────────

  async listAll(): Promise<HelpArticleListItem[]> {
    const rows = await this.prisma.helpArticle.findMany({
      orderBy: [{ categorie: 'asc' }, { ordre: 'asc' }],
    });
    return rows.map((r) => this.toListItem(r));
  }

  async upsert(input: HelpArticleUpsertInput): Promise<HelpArticle> {
    const row = await this.prisma.helpArticle.upsert({
      where: { slug: input.slug },
      create: input,
      update: {
        titre: input.titre,
        categorie: input.categorie,
        resume: input.resume,
        corps: input.corps,
        ordre: input.ordre,
        publie: input.publie,
      },
    });
    return this.toArticle(row);
  }

  async remove(slug: string): Promise<{ supprime: true }> {
    const row = await this.prisma.helpArticle.findUnique({ where: { slug }, select: { id: true } });
    if (!row) throw new NotFoundException('Article introuvable');
    await this.prisma.helpArticle.delete({ where: { id: row.id } });
    return { supprime: true };
  }

  private toArticle(r: Row): HelpArticle {
    return {
      id: r.id,
      slug: r.slug,
      titre: r.titre,
      categorie: r.categorie,
      resume: r.resume,
      corps: r.corps,
      ordre: r.ordre,
      publie: r.publie,
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private toListItem(r: Row): HelpArticleListItem {
    const { corps: _corps, ...rest } = this.toArticle(r);
    void _corps;
    return rest;
  }
}
