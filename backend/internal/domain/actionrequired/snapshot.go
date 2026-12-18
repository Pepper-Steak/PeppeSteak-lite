// Package actionrequired evaluates current observations for the lender's action list.
package actionrequired

import "time"

// Snapshot combines current observations and public identifiers supplied by the source contexts.
type Snapshot struct {
	Operations   []Operation
	Observations []Observation
	Worker       *WorkerRun
	Secrets      []SecretSchedule
	Storage      []StorageUsage
}

// Reference contains only an API identifier and an optional display name.
type Reference struct {
	ID   string
	Name string
}

// Operation is the shared Operation ID and its current status and stop time.
type Operation struct {
	ID        string
	Status    string
	StoppedAt time.Time
}

// Observation represents a current or resolved discrepancy recorded by a source context.
// Reason is one of the drift, connectivity and firewall reasons.
type Observation struct {
	Reason     Reason
	Target     Reference
	Present    bool
	DetectedAt time.Time
}

// WorkerRun holds the last recorded cycle and the configured maximum interval without a cycle.
// A nil WorkerRun means the source has no recorded cycle.
type WorkerRun struct {
	LastRunAt  time.Time
	MaxSilence time.Duration
}

// SecretSchedule contains only a public ID and schedule metadata.
type SecretSchedule struct {
	ID         string
	ExpiresAt  time.Time
	RotateAt   time.Time
	ObservedAt time.Time
}

// StorageUsage is a confirmed percentage reading for a storage resource.
type StorageUsage struct {
	Target     Reference
	Percent    float64
	ObservedAt time.Time
}
