package identity

// managementCore shares transaction, authorization, and audit behavior between identity services.
type managementCore struct {
	store ManagementStore
	clock Clock
	audit AuditLogger
}

func newManagementCore(store ManagementStore, clock Clock, audit AuditLogger) *managementCore {
	return &managementCore{store: store, clock: clock, audit: audit}
}

type invitationSupport struct {
	secrets InvitationSecrets
}
