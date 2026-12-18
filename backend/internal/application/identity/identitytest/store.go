// Package identitytest supplies transactional test doubles; production code must not use it.
package identitytest

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"maps"
	"sync"
	"sync/atomic"
	"time"

	app "github.com/Pepper-Steak/PeppeSteak/backend/internal/application/identity"
	domain "github.com/Pepper-Steak/PeppeSteak/backend/internal/domain/identity"
)

// Store is a serial, copy-on-write fake with rollback and commit fault injection.
type Store struct {
	mu          sync.Mutex
	Users       map[domain.UserID]domain.User
	Invitations map[string]domain.Invitation
	Revoked     map[string]bool
	Failure     error
}

// NewStore initializes an owner and empty state.
func NewStore() *Store {
	return &Store{
		mu: sync.Mutex{},
		Users: map[domain.UserID]domain.User{
			"owner": domain.RestoreUser("owner", "Owner", domain.RoleOwner, nil, 1),
		},
		Invitations: map[string]domain.Invitation{},
		Revoked:     map[string]bool{},
		Failure:     nil,
	}
}

// Transact commits all changes together or discards them.
func (s *Store) Transact(_ context.Context, fn func(app.ManagementTransaction) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	copyStore := NewStore()
	copyStore.Users = maps.Clone(s.Users)
	copyStore.Invitations = maps.Clone(s.Invitations)
	copyStore.Revoked = maps.Clone(s.Revoked)

	err := fn(copyStore)
	if err != nil {
		return err
	}

	if s.Failure != nil {
		return s.Failure
	}

	s.Users, s.Invitations = copyStore.Users, copyStore.Invitations
	s.Revoked = copyStore.Revoked

	return nil
}

// FindUser returns the aggregate or not-found.
func (s *Store) FindUser(_ context.Context, id domain.UserID) (domain.User, error) {
	user, ok := s.Users[id]
	if !ok {
		return domain.User{}, domain.ErrUserNotFound
	}

	return user, nil
}

// ListUsers returns the snapshot's users.
func (s *Store) ListUsers(context.Context) ([]domain.User, error) {
	users := make([]domain.User, 0, len(s.Users))
	for _, user := range s.Users {
		users = append(users, user)
	}

	return users, nil
}

// AddUser checks uniqueness.
func (s *Store) AddUser(ctx context.Context, user domain.User) error {
	if _, ok := s.Users[user.ID()]; ok {
		return domain.ErrVersionConflict
	}

	return s.SaveUser(ctx, user)
}

// SaveUser enforces global external identity uniqueness.
func (s *Store) SaveUser(_ context.Context, user domain.User) error {
	for id, existing := range s.Users {
		if id == user.ID() {
			continue
		}

		for _, left := range existing.ExternalIdentities() {
			for _, right := range user.ExternalIdentities() {
				if left.ID() == right.ID() ||
					left.Issuer() == right.Issuer() && left.Subject() == right.Subject() {
					return domain.ErrExternalIdentityConflict
				}
			}
		}
	}

	s.Users[user.ID()] = user

	return nil
}

// FindInvitation looks up a digest, never plaintext.
func (s *Store) FindInvitation(_ context.Context, digest string) (domain.Invitation, error) {
	invitation, ok := s.Invitations[digest]
	if !ok {
		return domain.Invitation{}, domain.ErrInvitationNotFound
	}

	return invitation, nil
}

// SaveInvitation persists issuance or consumption.
func (s *Store) SaveInvitation(_ context.Context, invitation domain.Invitation) error {
	s.Invitations[invitation.Digest()] = invitation

	return nil
}

// FindUserByExternalIdentity finds the owner of an issuer/subject pair.
func (s *Store) FindUserByExternalIdentity(
	_ context.Context,
	issuer, subject string,
) (domain.User, error) {
	for _, user := range s.Users {
		for _, link := range user.ExternalIdentities() {
			if link.Issuer() == issuer && link.Subject() == subject {
				return user, nil
			}
		}
	}

	return domain.User{}, domain.ErrUserNotFound
}

// RevokeSession records server-side invalidation.
func (s *Store) RevokeSession(_ context.Context, reference string) error {
	s.Revoked[reference] = true

	return nil
}

// RevokeUserSessions invalidates all login methods for the user.
func (s *Store) RevokeUserSessions(_ context.Context, id domain.UserID) error {
	s.Revoked[string(id)] = true

	return nil
}

// Dependencies provides deterministic test-only time and tokens.
type Dependencies struct{ Counter atomic.Int64 }

// Now returns fixed UTC time.
func (*Dependencies) Now() time.Time { return time.Date(2026, 11, 26, 0, 0, 0, 0, time.UTC) }

// NewID returns a unique user-prefixed identifier.
func (d *Dependencies) NewID() string { return fmt.Sprintf("user-test-%d", d.Counter.Add(1)) }

// NewToken returns a unique long test token.
func (d *Dependencies) NewToken() (string, error) {
	return fmt.Sprintf("test-token-at-least-32-characters-%d", d.Counter.Add(1)), nil
}

// Digest produces the stored token hash.
func (*Dependencies) Digest(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}

// SeedInvitation stores a borrower named "invited" and an unconsumed personal invitation for token.
func SeedInvitation(store *Store, token string) error {
	deps := &Dependencies{Counter: atomic.Int64{}}
	store.Users["invited"] = domain.RestoreUser("invited", "Invited", domain.RoleBorrower, nil, 1)

	invitation, err := domain.NewInvitation("invite", "invited", deps.Digest(token), deps.Now())
	if err != nil {
		return err
	}

	store.Invitations[invitation.Digest()] = invitation

	return nil
}
