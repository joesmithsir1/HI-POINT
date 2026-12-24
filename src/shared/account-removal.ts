export function accountRemovalStatements(accountId: string): string[] {
  const otherMember = `SELECT account_id FROM project_members WHERE project_id = projects.id AND account_id <> ${accountId} ORDER BY added_at, account_id LIMIT 1`;
  return [
    `UPDATE projects SET owner_id = (${otherMember}) WHERE owner_id = ${accountId} AND EXISTS (${otherMember})`,
    `DELETE FROM projects WHERE owner_id = ${accountId}`,
    `DELETE FROM sessions WHERE account_id = ${accountId}`,
    `DELETE FROM accounts WHERE id = ${accountId}`,
  ];
}
