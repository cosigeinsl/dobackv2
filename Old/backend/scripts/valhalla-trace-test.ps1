$body = @{
    shape = @(
        @{ lat = 40.478251; lon = -3.879907 },
        @{ lat = 40.478301; lon = -3.879957 },
        @{ lat = 40.478351; lon = -3.880007 }
    )
    costing = "auto"
    shape_match = "map_snap"
    filters = @{
        attributes = @("edge.id", "edge.way_id", "edge.speed_limit", "edge.road_class", "edge.use", "edge.name", "matched.distance_from_trace_point", "matched.type")
        action = "include"
    }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://localhost:8002/trace_attributes" -Method Post -ContentType "application/json" -Body $body | ConvertTo-Json -Depth 10
