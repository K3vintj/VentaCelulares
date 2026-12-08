#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/a130737d00cdeab35c804c0a33751c77239b231bfea30fe789877f8e71722fd7/contract';
import startContract from '../../snapshots/a130737d00cdeab35c804c0a33751c77239b231bfea30fe789877f8e71722fd7/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ba62a75bce67e41dbf8b0cb4933bcae938999ff1f0089c24c708ab966fa88ef7/contract';
import endContract from '../../snapshots/ba62a75bce67e41dbf8b0cb4933bcae938999ff1f0089c24c708ab966fa88ef7/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Product',
        column: col('salePrice', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
