package identity

import (
	"context"
	"unicode/utf8"

	"github.com/Pepper-Steak/PeppeSteak/backend/internal/application/apperror"
	domain "github.com/Pepper-Steak/PeppeSteak/backend/internal/domain/identity"
)

const minimumInvitationTokenRunes = 32

// AcceptInvitation links the verified identity atomically with token consumption.
func (s *ManagementService) AcceptInvitation(ctx context.Context, token string) error {
	session, ok := AuthenticatedSessionFromContext(ctx)
	if !ok || session.Issuer == "" || session.Subject == "" {
		return apperror.Unauthenticated()
	}

	if utf8.RuneCountInString(token) < minimumInvitationTokenRunes {
		return apperror.NotFound("invitation.not_found")
	}

	return s.transact(
		ctx,
		Principal{UserID: session.UserID, Role: ""},
		"invitation.accept",
		"invitation",
		managementAuthorizationNone,
		func(tx ManagementTransaction) error {
			invitation, err := tx.FindInvitation(ctx, s.invitations.secrets.Digest(token))
			if err != nil {
				return err
			}

			invitation, err = invitation.Consume(s.clock.Now())
			if err != nil {
				return err
			}

			err = s.linkInvitedUser(ctx, tx, invitation.UserID(), session)
			if err != nil {
				return err
			}

			return tx.SaveInvitation(ctx, invitation)
		},
	)
}

func (s *ManagementService) linkInvitedUser(
	ctx context.Context,
	tx ManagementTransaction,
	id domain.UserID,
	session AuthenticatedSession,
) error {
	user, err := tx.FindUser(ctx, id)
	if err != nil {
		return err
	}

	link, err := domain.NewExternalIdentity(
		domain.ExternalIdentityID(s.invitations.secrets.NewID()),
		session.Issuer,
		session.Subject,
		session.DisplayName,
		s.clock.Now(),
	)
	if err != nil {
		return err
	}

	err = user.LinkExternalIdentity(link)
	if err != nil {
		return err
	}

	return tx.SaveUser(ctx, user)
}
