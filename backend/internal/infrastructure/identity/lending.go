package identity

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/Pepper-Steak/PeppeSteak/backend/internal/application/apperror"
	appidentity "github.com/Pepper-Steak/PeppeSteak/backend/internal/application/identity"
	domain "github.com/Pepper-Steak/PeppeSteak/backend/internal/domain/identity"
)

// LendingAccess implements the identity contract exposed to lending.
// Users are reread on every call; no external IdP is contacted.
type LendingAccess struct {
	users domain.Repository
}

// NewLendingAccess creates the identity adapter consumed by lending use cases.
func NewLendingAccess(users domain.Repository) *LendingAccess {
	return &LendingAccess{users: users}
}

// GetMe returns the current persisted profile and does not trust the session role.
func (a *LendingAccess) GetMe(
	ctx context.Context,
	caller appidentity.Principal,
) (appidentity.MeView, error) {
	user, err := a.users.FindByID(ctx, domain.UserID(caller.UserID))
	if errors.Is(err, domain.ErrUserNotFound) {
		return appidentity.MeView{}, apperror.Unauthenticated()
	}

	if err != nil {
		return appidentity.MeView{}, fmt.Errorf("find lending caller: %w", err)
	}

	return appidentity.NewMeView(&user), nil
}

// IsLender satisfies authorization.Lenders with the current persisted role.
func (a *LendingAccess) IsLender(ctx context.Context, caller appidentity.Principal) (bool, error) {
	profile, err := a.GetMe(ctx, caller)
	if err != nil {
		return false, err
	}

	return appidentity.ProfileIsLender(&profile, caller)
}

// VerifyBorrower accepts a registered individual.
func (a *LendingAccess) VerifyBorrower(
	ctx context.Context,
	borrower appidentity.BorrowerReference,
) error {
	if borrower.UserID == "" {
		return apperror.NotFound(apperror.CodeBorrowerNotFound)
	}

	_, err := a.users.FindByID(ctx, domain.UserID(borrower.UserID))
	if errors.Is(err, domain.ErrUserNotFound) {
		return apperror.NotFound(apperror.CodeBorrowerNotFound)
	}

	if err != nil {
		return fmt.Errorf("find lending borrower: %w", err)
	}

	return nil
}

// ActingBorrower accepts only the caller as an individual borrower.
func (*LendingAccess) ActingBorrower(
	_ context.Context,
	userID, borrowerID string,
	_ time.Time,
) (appidentity.BorrowerReference, error) {
	if userID == "" || borrowerID != userID {
		return appidentity.BorrowerReference{}, apperror.NotFound(apperror.CodeBorrowerNotFound)
	}

	return appidentity.BorrowerReference{UserID: userID}, nil
}
