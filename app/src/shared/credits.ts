/** Those credited on a Title in one Role. */
export type RoleCredits = {
	/**
	 * The Role, as the page heads it: its name, such as Director, or what heads its people, such as
	 * Directed by. Null for a Role with nothing to head it by.
	 */
	role: string | null;
	/** In billing order. */
	people: { personId: number; name: string }[];
};

/** A Title's credits, in order, gathered by Role. */
export function byRole(
	credits: {
		roleId: number;
		role: string | null;
		personId: number;
		name: string;
	}[],
): RoleCredits[] {
	const roles: (RoleCredits & { roleId: number })[] = [];
	for (const { roleId, role, personId, name } of credits) {
		const last = roles.at(-1);
		if (last?.roleId === roleId) {
			last.people.push({ personId, name });
		} else {
			roles.push({ roleId, role, people: [{ personId, name }] });
		}
	}
	return roles.map(({ role, people }) => ({ role, people }));
}
