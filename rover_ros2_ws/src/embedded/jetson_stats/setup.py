from setuptools import find_packages, setup

package_name = 'jetson_stats'

setup(
    name=package_name,
    version='0.1.0',
    packages=find_packages(exclude=['test']),
    data_files=[
        ('share/ament_index/resource_index/packages', ['resource/' + package_name]),
        ('share/' + package_name, ['package.xml']),
    ],
    install_requires=['setuptools'],
    zip_safe=True,
    maintainer='Ethan Shih',
    maintainer_email='TODO@todo.com',
    description='Publishes jtop Jetson stats as rover_interfaces/JetsonStats.',
    license='BSD-3-Clause',
    entry_points={
        'console_scripts': [
            'jetson_stats = jetson_stats.jetson_stats_node:main',
        ],
    },
)
