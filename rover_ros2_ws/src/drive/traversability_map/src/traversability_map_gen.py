#!/usr/bin/env python3
import rclpy
from rclpy.node import Node
import numpy as np
import math
from grid_map_msgs.msg import GridMap
from nav_msgs.msg import OccupancyGrid
from rclpy.qos import DurabilityPolicy, QoSProfile

class TraversabilityMapGen(Node):
    def __init__(self):
        # Initialize the node with the name 'starter_node'
        super().__init__('starter_node')
        
        # Create a simple logger message on startup
        self.get_logger().info("Starter Python Node has been initialized!")

        self.create_subscription(GridMap, "/grid_map", self.map_callback, 10)
        
        self.publisher = self.create_publisher(OccupancyGrid, "/traversability_map", 10)
        # Optional: Add a periodic timer (e.g., runs every 1.0 second)
        
        self.grid_size = 0
        self.map_x = 0
        self.map_y = 0


    
    def map_callback(self, msg):
        self.grid_size = msg.info.resolution
        self.map_y = msg.data[0].layout.dim[0].size
        self.map_x = msg.data[0].layout.dim[1].size

        costmap = np.full((self.map_x, self.map_y), np.nan, dtype=np.float32)

        for x in range(1, map_x -1):
            for y in range(1, map_y-1):
                if (self.elevation_at_cell(msg, x, y)!=None):
                    costmap[x,y] = self.cost(msg, x, y) / 0.25 * 100
                    costmap[x,y] = 100 if costmap[x,y] > 100 else costmap[x,y]

        grid = OccupancyGrid()
        grid.header = msg.header
        grid.info.map_load_time = msg.header.stamp
        grid.info.resolution = msg.info.resolution
        grid.info.width, grid.info.height = costmap.shape
        grid.info.origin.position.x = 0.0
        grid.info.origin.position.y = 0.0
        grid.info.origin.orientation.w = 1.0

        cells = np.full(costmap.shape, -1, dtype=np.int8)
        known = np.isfinite(costmap)
        cells[known] = np.rint(costmap[known])

        # Start at the southwest cell and write each row from west to east.
        grid.data.frombytes(cells[::-1, ::-1].T.tobytes())

        self.publisher.publish(grid)
        


                    

    def elevation_at_cell(self, msg, row, col):
        layer = msg.data[msg.layers.index("elevation")]
        cols, rows = (dim.size for dim in layer.layout.dim)

        if not (0 <= row < rows and 0 <= col < cols):
            raise IndexError("Cell is outside the grid map")

        buffer_row = (row + msg.outer_start_index) % rows
        buffer_col = (col + msg.inner_start_index) % cols
        index = layer.layout.data_offset + buffer_col * rows + buffer_row
        z = layer.data[index]
        return z if math.isfinite(z) else None


    def cost(self, msg, row, col):
        cost = 0
        N = 8
        current_elevation = self.elevation_at_cell(msg, row, col)
        grid_size = self.grid_size

        if (self.elevation_at_cell(msg, row-1, col)!= None):
            cost += ((self.elevation_at_cell(msg, row-1, col) - current_elevation)/grid_size) ** 2
        else:
            N-=1
        

        if (self.elevation_at_cell(msg, row+1, col)!= None):
            cost += ((self.elevation_at_cell(msg, row+1, col) - current_elevation)/grid_size) ** 2
        else:
            N-=1
        
        

        if (self.elevation_at_cell(msg, row, col+1)!= None):
            cost += ((self.elevation_at_cell(msg, row, col+1) - current_elevation)/grid_size) ** 2
        else:
            N-=1
        

        if (self.elevation_at_cell(msg, row, col-1)!= None):
            cost += ((self.elevation_at_cell(msg, row, col-1) - current_elevation)/grid_size) ** 2
        else:
            N-=1
        

        if (self.elevation_at_cell(msg, row-1, col-1)!= None):
            cost += ((self.elevation_at_cell(msg, row-1, col-1) - current_elevation)/(2**0.5 * grid_size)) ** 2
        else:
            N-=1
        

        if (self.elevation_at_cell(msg, row+1, col-1)!= None):
            cost += ((self.elevation_at_cell(msg, row+1, col-1) - current_elevation)/(2**0.5 * grid_size)) ** 2
        else:
            N-=1
        

        if (self.elevation_at_cell(msg, row-1, col+1)!= None):
            cost += ((self.elevation_at_cell(msg, row-1, col+1) - current_elevation)/(2**0.5 * grid_size)) ** 2
        else:
            N-=1
        

        if (self.elevation_at_cell(msg, row+1, col+1)!= None):
            cost += ((self.elevation_at_cell(msg, row+1, col+1) - current_elevation)/(2**0.5 * grid_size)) ** 2
        else:
            N-=1;
        

        #self.get_logger().info(f'cost: {cost}')

        return cost * 1/N if N>0 else np.nan


    

def main(args=None):
    # Initialize the ROS2 Python communications
    rclpy.init(args=args)
    
    # Instantiate the node
    node = TraversabilityMapGen()
    
    try:
        # Spin the node so callbacks (like timers) can execute
        rclpy.spin(node)
    except KeyboardInterrupt:
        node.get_logger().info("Shutting down node gracefully...")
    finally:
        # Cleanly shutdown the ROS2 context
        rclpy.shutdown()

if __name__ == '__main__':
    main()
