import { readFileSync, writeFileSync } from 'fs';

const file = '/Users/rajeshadeli/Desktop/workspace/whitefleet/server/node_modules/.prisma/client/index.d.ts';
let content = readFileSync(file, 'utf8');

// ─── Patch 1: Add invited_by_user_id, intended_group_id to invitationsSelect (3 variants)
// Pattern: designation_id?: boolean\n    companies?:
const selectPatch = `    designation_id?: boolean
    invited_by_user_id?: boolean
    intended_group_id?: boolean
    invited_by_user?: boolean | invitations$invited_by_userArgs<ExtArgs>
    intended_group?: boolean | invitations$intended_groupArgs<ExtArgs>
    companies?:`;
content = content.replaceAll(
  `    designation_id?: boolean\n    companies?: boolean | invitations$companiesArgs`,
  selectPatch.replace('companies?:', 'companies?: boolean | invitations$companiesArgs')
);

// ─── Patch 2: invitationsSelectScalar — add the scalar fields
content = content.replace(
  `    invited_systemrole?: boolean\n    designation_id?: boolean\n  }\n\n  export type invitationsOmit`,
  `    invited_systemrole?: boolean\n    designation_id?: boolean\n    invited_by_user_id?: boolean\n    intended_group_id?: boolean\n  }\n\n  export type invitationsOmit`
);

// ─── Patch 3: invitationsInclude — add the relation includes (all 3 variants)
content = content.replaceAll(
  `    companies?: boolean | invitations$companiesArgs<ExtArgs>\n  }\n  export type invitationsInclude`,
  `    companies?: boolean | invitations$companiesArgs<ExtArgs>\n    invited_by_user?: boolean | invitations$invited_by_userArgs<ExtArgs>\n    intended_group?: boolean | invitations$intended_groupArgs<ExtArgs>\n  }\n  export type invitationsInclude`
);
content = content.replaceAll(
  `    companies?: boolean | invitations$companiesArgs<ExtArgs>\n  }\n  export type invitationsIncludeUpdateMany`,
  `    companies?: boolean | invitations$companiesArgs<ExtArgs>\n    invited_by_user?: boolean | invitations$invited_by_userArgs<ExtArgs>\n    intended_group?: boolean | invitations$intended_groupArgs<ExtArgs>\n  }\n  export type invitationsIncludeUpdateMany`
);

// ─── Patch 4: invitationsCreateInput / UncheckedCreateInput — add invited_by_user_id, intended_group_id
// Find where designation_id? is in Create
content = content.replace(
  /(\s+designation_id\?:[^\n]+\n)(\s+companies\?: )/,
  (m, desig, comp) => `${desig}    invited_by_user_id?: bigint | null\n    intended_group_id?: string | null\n${comp}`
);
// Also UncheckedCreate 
content = content.replaceAll(
  /(\s+designation_id\?:[^\n]+)\n(\s+companies\?: companies)/g,
  (m, desig, comp) => `${desig}\n    invited_by_user_id?: bigint | null\n    intended_group_id?: string | null\n${comp}`
);

// ─── Patch 5: invitationsUpdateInput — add fields
content = content.replace(
  /(\s+designation_id\?:[^\n]+\n)(\s+companies\?: companies[A-Za-z])/,
  (m, desig, comp) => `${desig}    invited_by_user_id?: bigint | NullableBigIntFieldUpdateOperationsInput | null\n    intended_group_id?: string | NullableStringFieldUpdateOperationsInput | null\n${comp}`
);

// ─── Patch 6: invitations model result type — add the new fields
content = content.replace(
  `    designation_id: string | null\n  }\n  export type invitationsCountAggregateInputType`,
  `    designation_id: string | null\n    invited_by_user_id: bigint | null\n    intended_group_id: string | null\n  }\n  export type invitationsCountAggregateInputType`
);

// ─── Patch 7: user_group — add is_primary field
// In user_groupSelect
content = content.replace(
  `    group_id?: boolean\n  }, ExtArgs["result"]["user_group"]>`,
  `    group_id?: boolean\n    is_primary?: boolean\n  }, ExtArgs["result"]["user_group"]>`
);

// In user_group model type
content = content.replace(
  `    role: $Enums.systemroles | null\n    group_id: string | null\n  }`,
  `    role: $Enums.systemroles | null\n    is_primary: boolean\n    group_id: string | null\n  }`
);
content = content.replaceAll(
  `    role?: $Enums.systemroles | null\n    group_id?: string | null\n  }`,
  `    role?: $Enums.systemroles | null\n    is_primary?: boolean\n    group_id?: string | null\n  }`
);

// ─── Patch 8: Add stub args types for new invitations relations
const stubRelations = `
  type invitations$invited_by_userArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = usersDefaultArgs<ExtArgs>
  type invitations$intended_groupArgs<ExtArgs extends $Extensions.InternalArgs = $Extensions.DefaultArgs> = groupsDefaultArgs<ExtArgs>
`;
// Insert before the companiesDefaultArgs marker
content = content.replace(
  `  type invitations$companiesArgs`,
  stubRelations + `  type invitations$companiesArgs`
);

writeFileSync(file, content, 'utf8');
console.log('Patch applied successfully');
