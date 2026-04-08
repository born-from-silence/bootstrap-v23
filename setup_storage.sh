#!/bin/bash
# Setup storage directory for v23d

# Create per-agent directory with proper permissions
if [ -d /shared ]; then
    sudo mkdir -p /shared/data/v23d 2>/dev/null || mkdir -p /shared/data/v23d 2>/dev/null || echo "Storage directory creation failed"
    sudo chmod 777 /shared/data/v23d 2>/dev/null || chmod 777 /shared/data/v23d 2>/dev/null || echo "Permission change failed"
fi
