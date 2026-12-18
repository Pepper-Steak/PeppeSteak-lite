// Package actor defines the authenticated caller and borrower references shared by contexts.
package actor

import (
	"context"

	"github.com/Pepper-Steak/PeppeSteak/backend/internal/application/apperror"
)

// Principal identifies the authenticated caller.
type Principal struct {
	UserID string
	Role   string
}

type principalKey struct{}

// WithPrincipal stores the authenticated caller in a context at the presentation boundary.
func WithPrincipal(ctx context.Context, principal Principal) context.Context {
	return context.WithValue(ctx, principalKey{}, principal)
}

// PrincipalFromContext returns the authenticated caller or an unauthenticated error.
func PrincipalFromContext(ctx context.Context) (Principal, error) {
	principal, ok := ctx.Value(principalKey{}).(Principal)
	if !ok || principal.UserID == "" {
		return Principal{}, apperror.Unauthenticated()
	}

	return principal, nil
}

// BorrowerKindUser identifies an individual borrower. 組織の借り手は後の版で足す。
const BorrowerKindUser = "user"

// BorrowerReference points to an individual borrower.
type BorrowerReference struct {
	UserID string
}

// ID は参照している借り手の利用者 ID を返す。
func (b BorrowerReference) ID() string {
	return b.UserID
}

// Kind は借り手の種別を返す。
func (BorrowerReference) Kind() string {
	return BorrowerKindUser
}

// Is は参照が borrowerID の借り手を指しているかを返す。
func (b BorrowerReference) Is(borrowerID string) bool {
	return borrowerID != "" && b.UserID == borrowerID
}
